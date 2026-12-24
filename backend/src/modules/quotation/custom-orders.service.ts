import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Order, Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { OutboxRecipient, OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  acceptedSnapshot,
  assertCollectable,
  assertTransition,
  jsonObject,
} from './custom-order-rules';
import {
  AcceptQuoteDto,
  CustomOrdersQuery,
  CustomOrderTransitionDto,
} from './dto/custom-orders.dto';
import {
  closeCancelRequests,
  customCancelSelect,
  customCancelView,
} from '../order/order-cancel-rules';
import { OrderPaymentService } from '../order/order-payment.service';
import { savedDelivery } from './rfq-address';
import { fail } from './rfq-errors';
import { DAY, depositOf, requireBuyer, requireShop, vnDay } from './rfq-rules';

type Tx = Prisma.TransactionClient;
const limit = 10;
/** BR-4: days to pay the deposit when the quote has none. */
const DEPOSIT_DAYS = 3;
const progressSelect = { id: true, state: true, paymentState: true };
const itemSelect = {
  id: true,
  code: true,
  state: true,
  paymentState: true,
  deliveryMethod: true,
  amount: true,
  depositDue: true,
  depositDueAt: true,
  createdAt: true,
  shop: { select: { name: true } },
  rfq: { select: { code: true, quantity: true, unit: true } },
  lines: { take: 1, select: { productSnapshot: true } },
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof itemSelect }>;

function item(order: OrderRow) {
  const snapshot = jsonObject(order.lines[0]?.productSnapshot);
  const rfq = jsonObject(snapshot?.rfq);
  return {
    id: order.id,
    code: order.code,
    state: order.state,
    paymentState: order.paymentState,
    shopName: snapshot?.shopName ?? order.shop.name,
    deliveryMethod: order.deliveryMethod,
    amount: Number(order.amount),
    depositDue: Number(order.depositDue),
    depositDueAt: order.depositDueAt,
    createdAt: order.createdAt,
    rfqCode: rfq?.code ?? order.rfq?.code,
    quantity: rfq?.quantity ?? order.rfq?.quantity,
    unit: rfq?.unit ?? order.rfq?.unit,
  };
}

function acceptance(order: Pick<Order, 'id' | 'code' | 'state' | 'depositDue' | 'depositDueAt'>) {
  return {
    orderId: order.id,
    code: order.code,
    state: order.state,
    depositDue: Number(order.depositDue),
    depositDueAt: order.depositDueAt,
  };
}

function unavailable(): never {
  throw new BusinessException(
    SysError.INTERNAL,
    'Hệ thống đang gặp sự cố. Vui lòng thử lại.',
    HttpStatus.INTERNAL_SERVER_ERROR,
  );
}

async function nextCode(tx: Tx, now: Date) {
  const prefix = `DR-${vnDay(now).slice(0, 4)}-`;
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${'order-code:' + prefix}))`;
  // Numeric suffix order must remain correct after 9999.
  const [latest] = await tx.$queryRaw<{ code: string }[]>`
    SELECT code FROM orders WHERE code ~ ${'^' + prefix + '[0-9]+$'}
    ORDER BY length(code) DESC, code DESC LIMIT 1`;
  const number = latest ? Number(latest.code.slice(prefix.length)) + 1 : 1;
  return prefix + String(number).padStart(4, '0');
}

@Injectable()
export class CustomOrdersService {
  private readonly logger = new Logger(CustomOrdersService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly payments: OrderPaymentService,
  ) {}

  /** A buyer may own a shop, but only the buyer who sent this RFQ can accept. */
  async accept(
    user: AuthenticatedUser,
    rfqId: string,
    dto: AcceptQuoteDto,
    idempotencyKey: string,
  ) {
    const buyerId = requireBuyer(user, '20-05');
    const accepted = await this.prisma.$transaction(
      async (tx) => {
        // Use the checkout lock for keys shared across READY and CUSTOM. All invitation
        // mutations, including cancellation and expiry, serialize on the RFQ itself.
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${'checkout:' + buyerId}))`;
        await tx.$queryRaw`SELECT id FROM rfqs WHERE id=${rfqId}::uuid AND buyer_id=${buyerId}::uuid FOR UPDATE`;
        const existing = await tx.order.findFirst({
          where: { buyerId, idempotencyKey },
          select: {
            id: true,
            code: true,
            state: true,
            kind: true,
            rfqId: true,
            quoteId: true,
            depositDue: true,
            depositDueAt: true,
            quote: { select: { revision: true } },
          },
        });
        if (existing) {
          if (
            existing.kind !== 'CUSTOM' ||
            existing.rfqId !== rfqId.toLowerCase() ||
            existing.quoteId !== dto.quoteId.toLowerCase() ||
            existing.quote?.revision !== dto.revision
          ) {
            throw new BusinessException(
              SysError.IDEMPOTENCY_CONFLICT,
              'Yêu cầu trùng khóa giao dịch với dữ liệu khác.',
              HttpStatus.CONFLICT,
            );
          }
          return acceptance(existing);
        }
        const rfq = await tx.rfq.findFirst({
          where: { id: rfqId, buyerId },
          include: {
            buyer: { select: { fullName: true, phone: true } },
            category: { select: { name: true } },
            invitations: {
              select: {
                id: true,
                shopId: true,
                shop: { select: { ownerId: true, name: true, address: true } },
              },
            },
          },
        });
        if (!rfq) fail('20-05');
        if (rfq.status !== 'RECEIVING_QUOTES') fail('20-03');
        const quote = await tx.quote.findFirst({
          where: { id: dto.quoteId, invitation: { rfqId } },
          include: {
            invitation: {
              select: { quotes: { select: { id: true }, orderBy: { revision: 'desc' }, take: 1 } },
            },
          },
        });
        const winner = rfq.invitations.find((inv) => inv.id === quote?.invitationId);
        if (!quote || !winner) fail('20-05');
        if (quote.revision !== dto.revision || quote.invitation.quotes[0]?.id !== quote.id)
          fail('20-02');
        if (quote.status === 'EXPIRED' || quote.validUntil.getTime() <= Date.now()) fail('20-01');
        if (quote.status !== 'VALID') fail('20-03');
        const recipientSnapshot =
          rfq.deliveryMethod === 'SHOP_DELIVERY' ? savedDelivery(rfq.recipientSnapshot) : rfq.buyer;
        if (!recipientSnapshot) unavailable();

        const assets = await tx.asset.findMany({
          where: { ownerKind: 'RFQ', purpose: 'SAMPLE', ownerId: rfq.id, uploadedById: buyerId },
          select: { id: true, thumbnailKey: true },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
        });
        const productSnapshot = acceptedSnapshot(rfq, quote, winner.shop.name, assets);
        const code = await nextCode(tx, new Date());
        const now = new Date();
        if (quote.validUntil <= now) fail('20-01');
        const amount = quote.unitPrice * BigInt(rfq.quantity) + quote.shippingFee;
        const depositDue = depositOf(amount, quote.depositPercent);
        // BR-8: the deadline is fixed now; paying again later never moves it.
        const depositDueAt =
          depositDue > 0n
            ? new Date(now.getTime() + (quote.depositDeadlineDays ?? DEPOSIT_DAYS) * DAY)
            : null;
        const order = await tx.order.create({
          data: {
            buyerId,
            shopId: winner.shopId,
            kind: 'CUSTOM',
            rfqId: rfq.id,
            quoteId: quote.id,
            code,
            state: 'PENDING_PRODUCTION',
            paymentState: 'UNPAID',
            deliveryMethod: rfq.deliveryMethod,
            recipientSnapshot,
            deliverySnapshot: {
              method: rfq.deliveryMethod,
              fee: productSnapshot.quote.shippingFee,
              shopAddress: winner.shop.address,
            },
            amount,
            depositDue,
            depositDueAt,
            createdAt: now,
            idempotencyKey,
            lines: {
              create: {
                productSnapshot,
                specification: rfq.specifications,
                quantity: rfq.quantity,
                unitPrice: quote.unitPrice,
              },
            },
          },
        });
        await tx.rfq.update({ where: { id: rfq.id }, data: { status: 'ACCEPTED' } });
        await tx.quote.update({ where: { id: quote.id }, data: { status: 'ACCEPTED' } });
        await tx.quote.updateMany({
          where: {
            invitation: { rfqId },
            id: { not: quote.id },
            status: { in: ['VALID', 'EXPIRED'] },
          },
          data: { status: 'CLOSED' },
        });
        await tx.invitation.updateMany({
          where: { rfqId, updateRequestStatus: 'PENDING' },
          data: { updateRequestStatus: 'EXPIRED' },
        });
        await tx.rfqEvent.create({
          data: {
            rfqId,
            actorId: buyerId,
            action: 'ACCEPTED',
            fromState: rfq.status,
            toState: 'ACCEPTED',
            occurredAt: now,
          },
        });
        await tx.orderEvent.create({
          data: {
            orderId: order.id,
            actorId: buyerId,
            action: 'CREATED',
            toState: order.state,
            occurredAt: now,
          },
        });
        await this.outbox.emit(tx, {
          kind: 'CUSTOM_ORDER_CREATED',
          subjectType: 'CUSTOM_ORDER',
          subjectId: order.id,
          operationKey: `order:${order.id}:created`,
          actorId: buyerId,
          afterState: order.state,
          recipients: [
            {
              userId: winner.shop.ownerId,
              area: 'SELLER',
              template: 'NT-UC20-02',
              title: 'Báo giá được chấp nhận',
              body: `Buyer đã chấp nhận báo giá cho yêu cầu ${rfq.code}. Đơn ${order.code} ở trạng thái Chờ sản xuất. Tiền cọc: ${Number(depositDue).toLocaleString('vi-VN')} đồng (Chưa thanh toán). Chỉ bắt đầu sản xuất khi Buyer đã đặt cọc (nếu có).`,
            },
          ],
        });
        const others = rfq.invitations.filter((inv) => inv.id !== winner.id);
        if (others.length)
          await this.outbox.emit(tx, {
            kind: 'RFQ_ACCEPTED',
            subjectType: 'RFQ',
            subjectId: rfq.id,
            operationKey: `rfq:${rfq.id}:accepted`,
            actorId: buyerId,
            beforeState: rfq.status,
            afterState: 'ACCEPTED',
            recipients: others.map((inv) => ({
              userId: inv.shop.ownerId,
              area: 'SELLER',
              template: 'NT-UC20-03',
              title: 'Yêu cầu đã chốt',
              body: `Yêu cầu ${rfq.code} đã được chốt. Báo giá của bạn đã đóng.`,
            })),
          });
        return acceptance(order);
      },
      { timeout: 15000 },
    );
    return { ...accepted, ...(await this.openDeposit(accepted)) };
  }

  /** Step 8, after the commit: the order stands even when the gateway cannot be reached (Alt-06). */
  private async openDeposit(order: { orderId: string; state: string; depositDue: number }) {
    if (order.depositDue === 0 || order.state !== 'PENDING_PRODUCTION')
      return { payUrl: null, paymentError: null };
    try {
      return { payUrl: await this.payments.startDeposit(order.orderId), paymentError: null };
    } catch (err) {
      if (!(err instanceof BusinessException)) throw err;
      return { payUrl: null, paymentError: { code: err.code, message: err.message } };
    }
  }

  /** Alt-06: `payUrl` is null when an earlier transaction turned out to be paid. */
  async retryDeposit(user: AuthenticatedUser, id: string) {
    await this.ownOrder(user, id, '20-05');
    return { payUrl: await this.payments.startDeposit(id) };
  }

  /** Back from the gateway: asks it for the result first, then answers like `detail`. */
  async depositStatus(user: AuthenticatedUser, id: string) {
    await this.ownOrder(user, id, '21-01');
    await this.payments.refresh(id);
    return this.detail(user, id);
  }

  private async ownOrder(user: AuthenticatedUser, id: string, denied: '20-05' | '21-01') {
    const buyerId = requireBuyer(user, denied);
    const order = await this.prisma.order.findFirst({
      where: { id, buyerId, kind: 'CUSTOM' },
      select: { id: true },
    });
    if (!order) fail(denied);
  }

  async list(user: AuthenticatedUser, query: CustomOrdersQuery) {
    const scope =
      query.role === 'seller'
        ? { shopId: requireShop(user, '21-01'), shop: { ownerId: user.id } }
        : { buyerId: requireBuyer(user, '21-01') };
    const page = query.page ?? 1;
    const q = query.q?.trim();
    const code = { contains: q, mode: 'insensitive' } as const;
    const where: Prisma.OrderWhereInput = {
      ...scope,
      kind: 'CUSTOM',
      ...(query.tab && query.tab !== 'ALL' ? { state: query.tab } : {}),
      ...(q ? { OR: [{ code }, { rfq: { code } }] } : {}),
    };
    try {
      const [rows, total] = await this.prisma.$transaction(
        [
          this.prisma.order.findMany({
            where,
            select: itemSelect,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: limit,
            skip: (page - 1) * limit,
          }),
          this.prisma.order.count({ where }),
        ],
        { isolationLevel: 'RepeatableRead' },
      );
      return { items: rows.map(item), page, limit, total, totalPages: Math.ceil(total / limit) };
    } catch {
      fail('21-02');
    }
  }

  async detail(user: AuthenticatedUser, id: string) {
    const buyerId = requireBuyer(user, '21-01');
    const scope: Prisma.OrderWhereInput[] = [{ buyerId }];
    if (user.accountType === 'ARTISAN' && user.shopId)
      scope.push({ shopId: user.shopId, shop: { ownerId: user.id } });
    // The order fields and its events must be from the same committed snapshot.
    const order = await this.prisma
      .$transaction(
        (tx) =>
          tx.order.findFirst({
            where: { id, kind: 'CUSTOM', OR: scope },
            select: {
              ...itemSelect,
              buyerId: true,
              recipientSnapshot: true,
              deliverySnapshot: true,
              shippingNote: true,
              deliveredAt: true,
              balanceCollectedAt: true,
              ...customCancelSelect,
              events: {
                orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
                select: {
                  id: true,
                  actorId: true,
                  action: true,
                  fromState: true,
                  toState: true,
                  reason: true,
                  occurredAt: true,
                },
              },
            },
          }),
        { isolationLevel: 'RepeatableRead' },
      )
      .catch(() => fail('21-02'));
    if (!order) fail('21-01');
    const snapshot = jsonObject(order.lines[0]?.productSnapshot);
    const role = order.buyerId === user.id ? 'buyer' : 'seller';
    return {
      ...item(order),
      ...customCancelView(order, role),
      role,
      recipientSnapshot: order.recipientSnapshot,
      deliverySnapshot: order.deliverySnapshot,
      shippingNote: order.shippingNote,
      deliveredAt: order.deliveredAt,
      balanceCollectedAt: order.balanceCollectedAt,
      rfq: snapshot?.rfq ?? null,
      quote: snapshot?.quote ?? null,
      events: order.events.map(({ actorId, ...event }) => ({
        ...event,
        actor: actorId === null ? 'SYSTEM' : actorId === order.buyerId ? 'BUYER' : 'SELLER',
      })),
    };
  }

  async transition(user: AuthenticatedUser, id: string, dto: CustomOrderTransitionDto) {
    return this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, id);
      if (!order) fail('22-04');
      if (dto.state === 'COMPLETED') {
        if (requireBuyer(user, '22-04') !== order.buyerId) fail('22-04');
      } else if (requireShop(user, '22-04') !== order.shopId || user.id !== order.shop.ownerId)
        fail('22-04');
      assertTransition(order, dto);
      return this.advance(tx, order, dto, user.id);
    });
  }

  async collectBalance(user: AuthenticatedUser, id: string) {
    const shopId = requireShop(user, '22-04');
    return this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, id);
      if (!order || order.shopId !== shopId || order.shop.ownerId !== user.id) fail('22-04');
      assertCollectable(order);
      const now = new Date();
      const updated = await tx.order.update({
        where: { id },
        data: { balanceCollectedAt: now, paymentState: 'PAID' },
        select: progressSelect,
      });
      await tx.orderEvent.create({
        data: {
          orderId: id,
          actorId: user.id,
          action: 'BALANCE_COLLECTED',
          fromState: order.state,
          toState: order.state,
          occurredAt: now,
        },
      });
      return updated;
    });
  }

  async autoComplete(now = new Date()) {
    const cutoff = new Date(now.getTime() - 7 * DAY);
    const due = await this.prisma.order.findMany({
      where: { kind: 'CUSTOM', state: 'DELIVERED', deliveredAt: { lte: cutoff } },
      select: { id: true },
    });
    let completed = 0;
    for (const { id } of due) {
      try {
        const changed = await this.prisma.$transaction(async (tx) => {
          const order = await lockOrder(tx, id);
          if (
            !order ||
            order.state !== 'DELIVERED' ||
            !order.deliveredAt ||
            order.deliveredAt > cutoff
          )
            return false;
          await this.advance(tx, order, { state: 'COMPLETED' }, null);
          return true;
        });
        if (changed) completed++;
      } catch {
        this.logger.error(`Could not auto-complete custom order ${id}`);
      }
    }
    return completed;
  }

  private async advance(
    tx: Tx,
    order: LockedOrder,
    dto: CustomOrderTransitionDto,
    actorId: string | null,
  ) {
    const { id: orderId, state: fromState } = order;
    const { state: toState } = dto;
    const now = new Date();
    const action = actorId === null ? 'AUTO_COMPLETED' : toState;
    const updated = await tx.order.update({
      where: { id: orderId },
      select: progressSelect,
      data: {
        state: toState,
        ...(toState === 'SHIPPING' ? { shippingNote: dto.shippingNote?.trim() || null } : {}),
        ...(toState === 'DELIVERED' ? { deliveredAt: now } : {}),
        ...(dto.balanceCollected ? { balanceCollectedAt: now, paymentState: 'PAID' } : {}),
      },
    });
    // UC-33 Alt-12: nothing is left to decide once the goods are on their way.
    if (toState === 'SHIPPING' || toState === 'DELIVERED') await closeCancelRequests(tx, orderId);
    await tx.orderEvent.create({
      data: { orderId, actorId, action, fromState, toState, occurredAt: now },
    });
    // No separate notice when starting production (UC-29).
    const recipients = progressRecipients(order, dto, actorId === null);
    if (recipients.length)
      await this.outbox.emit(tx, {
        kind: `CUSTOM_ORDER_${action}`,
        subjectType: 'CUSTOM_ORDER',
        subjectId: orderId,
        operationKey: `order:${orderId}:${action}`,
        actorId,
        beforeState: fromState,
        afterState: toState,
        recipients,
      });
    return updated;
  }
}

async function lockOrder(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM orders WHERE id=${id}::uuid AND kind='CUSTOM' FOR UPDATE`;
  return tx.order.findFirst({
    where: { id, kind: 'CUSTOM' },
    select: {
      id: true,
      code: true,
      buyerId: true,
      shopId: true,
      shop: { select: { ownerId: true } },
      state: true,
      deliveryMethod: true,
      depositDue: true,
      paymentState: true,
      deliveredAt: true,
      balanceCollectedAt: true,
    },
  });
}

type LockedOrder = NonNullable<Awaited<ReturnType<typeof lockOrder>>>;

function progressRecipients(
  order: LockedOrder,
  dto: CustomOrderTransitionDto,
  automatic: boolean,
): OutboxRecipient[] {
  const buyer = { userId: order.buyerId, area: 'BUYER' } as const;
  const seller = { userId: order.shop.ownerId, area: 'SELLER' } as const;
  switch (dto.state) {
    case 'IN_PRODUCTION':
      return [];
    case 'SHIPPING':
      return [
        {
          ...buyer,
          template: 'NT-UC22-01',
          title: 'Đơn đang được giao',
          body: `Đơn ${order.code} đang được giao. ${dto.shippingNote?.trim() ?? ''}`.trim(),
        },
      ];
    case 'DELIVERED':
      return [
        {
          ...buyer,
          template: 'NT-UC22-02',
          title: 'Đơn đã giao',
          body: `Đơn ${order.code} đã giao. Vui lòng xác nhận đã nhận; đơn sẽ tự hoàn tất sau 7 ngày nếu bạn không xác nhận.`,
        },
      ];
    case 'COMPLETED':
      if (automatic)
        return [buyer, seller].map((recipient) => ({
          ...recipient,
          template: 'NT-UC22-04',
          title: 'Đơn tự động hoàn tất',
          body: `Đơn ${order.code} đã tự động hoàn tất sau 7 ngày kể từ khi giao.`,
        }));
      return [
        {
          ...seller,
          template: 'NT-UC22-03',
          title: 'Buyer đã nhận hàng',
          body: `Buyer đã xác nhận nhận đơn ${order.code}. Đơn đã hoàn tất.`,
        },
      ];
  }
}
