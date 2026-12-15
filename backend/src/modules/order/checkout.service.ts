import { HttpStatus, Injectable } from '@nestjs/common';
import { DeliveryMethod, PaymentMethod, Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { resolveUnits } from './address-units';
import { assertCanBuy, productSelect, unavailableReason } from './cart.service';
import {
  CHECKOUT_DELIVERY_METHODS,
  CheckoutDto,
  CheckoutPaymentMethod,
  RecipientDto,
} from './dto/checkout.dto';
import { newOrderNotice, OrderPaymentService } from './order-payment.service';
import {
  CONFIRM_WINDOW_MS,
  DeliverySnapshot,
  orderInclude,
  OrderView,
  PAYMENT_WINDOW_MS,
  ProductSnapshot,
  ReadyState,
  RecipientSnapshot,
  toOrderView,
} from './order-view';

export const CheckoutError = {
  ITEMS_UNAVAILABLE: 'ERR-UC31-01',
  INVALID_RECIPIENT: 'ERR-UC31-02',
  DELIVERY_CHANGED: 'ERR-UC31-03',
  PRICE_CHANGED: 'ERR-UC31-04',
} as const;

const VN_PHONE = /^0\d{9}$/;
const TIMEZONE = 'Asia/Ho_Chi_Minh';

interface CheckoutLine {
  productId: string;
  name: string;
  slug: string;
  image: string | null;
  price: number;
  quantity: number;
  availableQty: number;
}

export interface DeliveryOptionView {
  method: (typeof CHECKOUT_DELIVERY_METHODS)[number];
  fee: number;
}

export interface CheckoutResult {
  order: OrderView;
  /** Gateway page to open for ZaloPay (Alt-02); null for COD. */
  payUrl: string | null;
  /** ERR-UC31-06 when the gateway could not open a transaction; the order still waits for payment. */
  paymentError: { code: string; message: string } | null;
}

type Problem = { productId: string; name: string; available: number; reason: string };

/**
 * UC-31 checkout for one workshop's selected cart items. Stock is held, prices are locked and the
 * order is created in one transaction (BR-3, BR-4); a repeated request returns the same order (BR-10).
 */
@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
    private readonly outbox: OutboxService,
    private readonly payments: OrderPaymentService,
  ) {}

  /** `POST /checkout/preview` (step 1-2): checks the items again and lists what the page needs. */
  async preview(user: AuthenticatedUser, productIds: string[]) {
    assertCanBuy(user);
    const lines = await this.loadLines(this.prisma, user, productIds);
    const shopId = (
      await this.prisma.product.findUniqueOrThrow({
        where: { id: lines[0].productId },
        select: { shopId: true },
      })
    ).shopId;
    const [shop, options, account] = await Promise.all([
      this.prisma.shop.findUniqueOrThrow({
        where: { id: shopId },
        select: { id: true, name: true, slug: true, address: true },
      }),
      this.deliveryOptions(this.prisma, shopId),
      this.prisma.account.findUniqueOrThrow({
        where: { id: user.id },
        select: { fullName: true, phone: true },
      }),
    ]);
    return {
      shop,
      items: lines.map((l) => ({ ...l, lineTotal: l.price * l.quantity })),
      subtotal: lines.reduce((sum, l) => sum + l.price * l.quantity, 0),
      deliveryOptions: options,
      buyer: { fullName: account.fullName, phone: account.phone },
    };
  }

  /** `POST /checkout` (step 5-8). */
  async place(
    user: AuthenticatedUser,
    dto: CheckoutDto,
    idempotencyKey: string,
  ): Promise<CheckoutResult> {
    assertCanBuy(user);
    const recipient = validateRecipient(dto.recipient, dto.deliveryMethod);
    const note = (dto.note ?? '').trim();
    if (note.length > 500) throw invalidField('ghi chú (tối đa 500 ký tự)', 'note');

    const outcome = await this.prisma.$transaction(
      async (tx) => {
        // One checkout per buyer at a time, so a double click cannot create two orders (Alt-11).
        await lock(tx, `checkout:${user.id}`);
        const existing = await tx.order.findFirst({
          where: { buyerId: user.id, idempotencyKey },
          select: { id: true },
        });
        if (existing) return { orderId: existing.id, created: false };

        // Lock the rows in id order so two buyers racing for the last item queue up (AC-10).
        const ids = [...new Set(dto.productIds)].sort();
        await tx.$queryRaw`SELECT id FROM products WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
        const lines = await this.loadLines(tx, user, ids);
        const shop = await tx.shop.findUniqueOrThrow({
          where: {
            id: (await tx.product.findUniqueOrThrow({ where: { id: lines[0].productId } })).shopId,
          },
          select: { id: true, address: true, ownerId: true },
        });

        const options = await this.deliveryOptions(tx, shop.id);
        const option = options.find((o) => o.method === dto.deliveryMethod);
        if (!option || option.fee !== dto.shippingFee) {
          throw new BusinessException(
            CheckoutError.DELIVERY_CHANGED,
            'Phương thức giao hàng đã thay đổi. Vui lòng chọn lại.',
            HttpStatus.CONFLICT,
            { options },
          );
        }
        const expected = new Map(dto.prices.map((p) => [p.productId, p.price]));
        const changed = lines.filter((l) => expected.get(l.productId) !== l.price);
        if (changed.length) {
          throw new BusinessException(
            CheckoutError.PRICE_CHANGED,
            'Giá một số sản phẩm đã thay đổi. Vui lòng xem lại tổng thanh toán.',
            HttpStatus.CONFLICT,
            { items: changed.map((l) => ({ productId: l.productId, price: l.price })) },
          );
        }

        for (const line of lines) {
          await tx.product.update({
            where: { id: line.productId },
            data: { availableQty: { decrement: line.quantity } },
          });
        }

        const now = new Date();
        const online = dto.paymentMethod !== 'COD';
        const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
        const code = await nextOrderCode(tx, now);
        const state = online ? ReadyState.PENDING_PAYMENT : ReadyState.PENDING_CONFIRM;
        const delivery: DeliverySnapshot = {
          method: option.method,
          fee: option.fee,
          shopAddress: shop.address,
        };
        const order = await tx.order.create({
          data: {
            buyerId: user.id,
            shopId: shop.id,
            kind: 'READY',
            code,
            state,
            paymentMethod: paymentMethodOf(dto.paymentMethod),
            deliveryMethod: option.method as DeliveryMethod,
            recipientSnapshot: recipient as unknown as Prisma.InputJsonValue,
            deliverySnapshot: delivery as unknown as Prisma.InputJsonValue,
            note: note || null,
            amount: BigInt(subtotal + option.fee),
            paymentDueAt: online ? new Date(now.getTime() + PAYMENT_WINDOW_MS) : null,
            confirmDueAt: online ? null : new Date(now.getTime() + CONFIRM_WINDOW_MS),
            idempotencyKey,
            lines: {
              create: lines.map((l) => ({
                productId: l.productId,
                productSnapshot: {
                  name: l.name,
                  slug: l.slug,
                  image: l.image,
                } satisfies ProductSnapshot,
                quantity: l.quantity,
                unitPrice: BigInt(l.price),
              })),
            },
          },
        });
        await tx.cartItem.deleteMany({ where: { accountId: user.id, productId: { in: ids } } });
        await tx.orderEvent.create({
          data: { orderId: order.id, actorId: user.id, action: 'CREATED', toState: state },
        });
        if (!online) {
          await this.outbox.emit(tx, {
            kind: 'READY_ORDER_PLACED',
            subjectType: 'READY_ORDER',
            subjectId: order.id,
            operationKey: `order:${order.id}:placed`,
            actorId: user.id,
            afterState: state,
            recipients: [newOrderNotice(shop.ownerId, code, 'thu tiền khi giao')],
          });
        }
        return { orderId: order.id, created: true };
      },
      { timeout: 15000 },
    );

    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id: outcome.orderId },
      include: orderInclude,
    });
    let payUrl: string | null = null;
    let paymentError: CheckoutResult['paymentError'] = null;
    const awaitingPayment = order.state === ReadyState.PENDING_PAYMENT;
    if (awaitingPayment && (outcome.created || order.paymentAttempts.length === 0)) {
      try {
        payUrl = await this.payments.startPayment(order.id);
      } catch (err) {
        if (!(err instanceof BusinessException)) throw err;
        paymentError = { code: err.code, message: err.message };
      }
    }
    const fresh = await this.prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: orderInclude,
    });
    return { order: toOrderView(fresh), payUrl, paymentError };
  }

  /** Enabled methods with their fee (BR-5). GHN (Should) is not offered yet. */
  private async deliveryOptions(
    db: Prisma.TransactionClient | PrismaService,
    shopId: string,
  ): Promise<DeliveryOptionView[]> {
    const rows = await db.deliveryOption.findMany({
      where: { shopId, enabled: true, method: { in: [...CHECKOUT_DELIVERY_METHODS] } },
    });
    return CHECKOUT_DELIVERY_METHODS.flatMap((method) => {
      const row = rows.find((r) => r.method === method);
      return row ? [{ method, fee: method === 'PICKUP' ? 0 : Number(row.fee) }] : [];
    });
  }

  /**
   * Selected lines with the cart quantity and current price (step 1, step 6). Any line that cannot be
   * bought, or more than the stock, fails the whole checkout with ERR-UC31-01 (Alt-05, Alt-13).
   */
  private async loadLines(
    db: Prisma.TransactionClient | PrismaService,
    user: AuthenticatedUser,
    productIds: string[],
  ): Promise<CheckoutLine[]> {
    const ids = [...new Set(productIds)];
    const [rows, products] = await Promise.all([
      db.cartItem.findMany({ where: { accountId: user.id, productId: { in: ids } } }),
      db.product.findMany({ where: { id: { in: ids } }, select: productSelect }),
    ]);
    const qty = new Map(rows.map((r) => [r.productId, r.quantity]));
    const byId = new Map(products.map((p) => [p.id, p]));
    if (new Set(products.map((p) => p.shop.id)).size > 1) {
      throw new BusinessException(
        SysError.VALIDATION,
        'Mỗi lần thanh toán chỉ gồm món của một xưởng.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const problems: Problem[] = [];
    const lines: CheckoutLine[] = [];
    for (const id of ids) {
      const p = byId.get(id);
      const quantity = qty.get(id);
      if (!p || quantity === undefined) {
        problems.push({
          productId: id,
          name: p?.name ?? 'Sản phẩm',
          available: 0,
          reason: 'Không còn trong giỏ',
        });
        continue;
      }
      const reason = unavailableReason(p, user.shopId);
      if (reason || quantity > p.availableQty) {
        problems.push({
          productId: id,
          name: p.name,
          available: Math.max(0, p.availableQty),
          reason: reason ?? 'Không đủ số lượng',
        });
        continue;
      }
      lines.push({
        productId: id,
        name: p.name,
        slug: p.slug,
        image: null,
        price: Number(p.price),
        quantity,
        availableQty: p.availableQty,
      });
    }
    if (problems.length || lines.length === 0) {
      const list = problems.map((x) => `${x.name} (còn ${x.available})`).join(', ');
      throw new BusinessException(
        CheckoutError.ITEMS_UNAVAILABLE,
        `Một số sản phẩm không còn đủ để đặt: ${list}. Vui lòng kiểm tra lại giỏ hàng.`,
        HttpStatus.CONFLICT,
        { items: problems },
      );
    }
    await this.attachImages(lines);
    return lines;
  }

  private async attachImages(lines: CheckoutLine[]) {
    const images = await this.prisma.asset.findMany({
      where: { ownerKind: 'PRODUCT', ownerId: { in: lines.map((l) => l.productId) } },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    for (const line of lines) {
      const img = images.find((i) => i.ownerId === line.productId);
      if (img) {
        const view = this.assets.toView(img);
        line.image = view.thumbnailUrl ?? view.url;
      }
    }
  }
}

function paymentMethodOf(method: CheckoutPaymentMethod): PaymentMethod {
  return method === 'COD' ? PaymentMethod.COD : PaymentMethod.ZALOPAY;
}

function invalidField(label: string, field: string) {
  return new BusinessException(
    CheckoutError.INVALID_RECIPIENT,
    `Vui lòng nhập ${label} hợp lệ.`,
    HttpStatus.UNPROCESSABLE_ENTITY,
    { field },
  );
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Data Fields of UC-31 (Alt-06): the address is needed only when the workshop delivers. */
export function validateRecipient(input: RecipientDto, deliveryMethod: string): RecipientSnapshot {
  const fullName = text(input.fullName);
  if (fullName.length < 1 || fullName.length > 100)
    throw invalidField('họ tên người nhận', 'fullName');
  const phone = text(input.phone);
  if (!VN_PHONE.test(phone)) throw invalidField('số điện thoại', 'phone');
  if (deliveryMethod === 'PICKUP') return { fullName, phone };

  const provinceCode = text(input.provinceCode);
  const wardCode = text(input.wardCode);
  if (!provinceCode) throw invalidField('tỉnh/thành phố', 'provinceCode');
  const units = resolveUnits(provinceCode, wardCode);
  if (!units) throw invalidField('phường/xã', 'wardCode');
  const addressDetail = text(input.addressDetail);
  if (addressDetail.length < 5 || addressDetail.length > 255) {
    throw invalidField('số nhà, tên đường', 'addressDetail');
  }
  return { fullName, phone, ...units, addressDetail };
}

/** Transaction-scoped advisory lock on a text key. */
async function lock(tx: Prisma.TransactionClient, key: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${key}))`;
}

/** MH-<year>-<4 digits>, increasing and unique (BR-9); serialised by an advisory lock. */
async function nextOrderCode(tx: Prisma.TransactionClient, now: Date): Promise<string> {
  const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: TIMEZONE }).format(now);
  const prefix = `MH-${year}-`;
  await lock(tx, `order-code:${prefix}`);
  const last = await tx.order.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: 'desc' },
    select: { code: true },
  });
  const next = last ? Number(last.code.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(next).padStart(4, '0')}`;
}
