import { HttpStatus, Injectable } from '@nestjs/common';
import { AccountType, Prisma, ProductKind, ProductVisibility, ShopStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { MAX_CART_LINES } from './dto/cart.dto';

/** UC-30 Error Messages; texts match docs/design/error-codes.md §3.8. */
export const CartError = {
  OVER_STOCK: 'ERR-UC30-01',
  INVALID_QUANTITY: 'ERR-UC30-02',
  CANNOT_ADD: 'ERR-UC30-03',
  ADMIN: 'ERR-UC30-05',
} as const;

/** UC-30 Alt-05 reasons shown in "Không khả dụng". */
export const UnavailableReason = {
  OWN_SHOP: 'Sản phẩm của xưởng bạn',
  NOT_FOR_SALE: 'Sản phẩm không còn bán',
  SHOP_PAUSED: 'Xưởng đang tạm ngừng nhận giao dịch mới',
  OUT_OF_STOCK: 'Hết hàng',
} as const;

/** ERR-UC30-03 {{reason}} values. */
const AddBlockReason = {
  OWN_SHOP: 'đây là sản phẩm của xưởng bạn',
  CUSTOM_ONLY: 'sản phẩm này chỉ nhận đặt riêng',
  NOT_FOR_SALE: 'sản phẩm không còn bán',
  SHOP_PAUSED: 'xưởng đang tạm ngừng nhận giao dịch mới',
  OUT_OF_STOCK: 'sản phẩm đã hết hàng',
} as const;

export interface CartShopView {
  id: string;
  name: string;
  slug: string;
}

export interface CartLineView {
  productId: string;
  slug: string;
  name: string;
  /** Current price in VND (BR-6); never the price at the time of adding. */
  price: number;
  availableQty: number;
  quantity: number;
  image: { url: string; thumbnailUrl: string | null } | null;
  shop: CartShopView;
  /** Set when the line sits in "Không khả dụng" (BR-5). */
  unavailableReason: string | null;
  /** Quantity was lowered to the available stock on this load (BR-7, ERR-UC30-01 inline). */
  adjusted: boolean;
}

export interface CartView {
  groups: { shop: CartShopView; items: CartLineView[] }[];
  unavailable: CartLineView[];
  /** Number of lines, shown on the cart icon ("99+" from 100). */
  lineCount: number;
}

export const productSelect = {
  id: true,
  slug: true,
  name: true,
  kind: true,
  price: true,
  availableQty: true,
  visibility: true,
  shop: { select: { id: true, name: true, slug: true, status: true } },
} satisfies Prisma.ProductSelect;

type CartProduct = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

interface RawLine {
  productId: string;
  quantity: number;
}

/**
 * UC-30 cart. Buyer carts live in `cart_items` (BR-3); guest carts stay in the browser and are only
 * priced here (`preview`) or merged on sign-in (`merge`). Adding never touches stock (BR-1).
 */
@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
  ) {}

  /** `GET /cart`: lowers quantities above the current stock and saves that (BR-7). */
  async get(user: AuthenticatedUser): Promise<CartView> {
    assertCanBuy(user);
    const rows = await this.prisma.cartItem.findMany({
      where: { accountId: user.id },
      select: { productId: true, quantity: true },
    });
    const view = await this.buildView(rows, user.shopId, true);
    const capped = [...view.groups.flatMap((g) => g.items), ...view.unavailable].filter(
      (l) => l.adjusted,
    );
    for (const line of capped) {
      await this.prisma.cartItem.update({
        where: { accountId_productId: { accountId: user.id, productId: line.productId } },
        data: { quantity: line.quantity },
      });
    }
    return view;
  }

  /** `POST /cart/preview`: prices a guest's browser cart without saving anything. */
  async preview(items: { productId: string; quantity: unknown }[]): Promise<CartView> {
    return this.buildView(normalizeLines(items), null, false);
  }

  /** `POST /cart/items`: adds `quantity` (default 1) to the line, never above the stock (Alt-02). */
  async add(user: AuthenticatedUser, productId: string, rawQuantity: unknown): Promise<CartView> {
    assertCanBuy(user);
    const product = await this.findProduct(productId);
    const block = product ? addBlockReason(product, user.shopId) : AddBlockReason.NOT_FOR_SALE;
    if (block || !product) {
      throw new BusinessException(
        CartError.CANNOT_ADD,
        `Không thể thêm sản phẩm này vào giỏ: ${block}.`,
        HttpStatus.CONFLICT,
        { productId, reason: block },
      );
    }
    const wanted = rawQuantity === undefined ? 1 : parseQuantity(rawQuantity);
    if (wanted === null) throw invalidQuantity(product.availableQty);

    const key = { accountId_productId: { accountId: user.id, productId } };
    const current = (await this.prisma.cartItem.findUnique({ where: key }))?.quantity ?? 0;
    const available = product.availableQty;
    if (current >= available) throw overStock(productId, available, current);

    const next = Math.min(current + wanted, available);
    await this.prisma.cartItem.upsert({
      where: key,
      create: { accountId: user.id, productId, quantity: next },
      update: { quantity: next },
    });
    if (next < current + wanted) throw overStock(productId, available, next);
    return this.get(user);
  }

  /** `PUT /cart/items/{productId}`: sets an exact quantity 1..stock (step 7, Alt-02, Alt-03). */
  async setQuantity(
    user: AuthenticatedUser,
    productId: string,
    rawQuantity: unknown,
  ): Promise<CartView> {
    assertCanBuy(user);
    const key = { accountId_productId: { accountId: user.id, productId } };
    const line = await this.prisma.cartItem.findUnique({ where: key });
    const product = line ? await this.findProduct(productId) : null;
    if (!line || !product) {
      throw new BusinessException(
        SysError.NOT_FOUND,
        'Món này không còn trong giỏ.',
        HttpStatus.NOT_FOUND,
      );
    }
    const reason = unavailableReason(product, user.shopId);
    if (reason) {
      throw new BusinessException(
        CartError.CANNOT_ADD,
        `Không thể đổi số lượng món này: ${reason.toLowerCase()}.`,
        HttpStatus.CONFLICT,
        { productId, reason },
      );
    }
    const wanted = parseQuantity(rawQuantity);
    if (wanted === null) throw invalidQuantity(product.availableQty);
    const next = Math.min(wanted, product.availableQty);
    await this.prisma.cartItem.update({ where: key, data: { quantity: next } });
    if (next < wanted) throw overStock(productId, product.availableQty, next);
    return this.get(user);
  }

  /** `DELETE /cart/items/{productId}` (Alt-07); removing a missing line is a no-op. */
  async remove(user: AuthenticatedUser, productId: string): Promise<CartView> {
    assertCanBuy(user);
    await this.prisma.cartItem.deleteMany({ where: { accountId: user.id, productId } });
    return this.get(user);
  }

  /**
   * `POST /cart/merge` (Alt-01, BR-3): adds the browser cart to the account cart. Same products add up,
   * capped at the stock; own-shop and unavailable lines are kept so nothing is lost.
   */
  async merge(
    user: AuthenticatedUser,
    items: { productId: string; quantity: unknown }[],
  ): Promise<CartView & { adjusted: boolean }> {
    assertCanBuy(user);
    const incoming = normalizeLines(items);
    let adjusted = false;
    if (incoming.length > 0) {
      const products = await this.prisma.product.findMany({
        where: { id: { in: incoming.map((l) => l.productId) } },
        select: { id: true, availableQty: true },
      });
      const stock = new Map(products.map((p) => [p.id, p.availableQty]));
      await this.prisma.$transaction(async (tx) => {
        const existing = new Map(
          (
            await tx.cartItem.findMany({
              where: { accountId: user.id, productId: { in: [...stock.keys()] } },
              select: { productId: true, quantity: true },
            })
          ).map((r) => [r.productId, r.quantity]),
        );
        for (const line of incoming) {
          const available = stock.get(line.productId);
          if (available === undefined) continue;
          const sum = (existing.get(line.productId) ?? 0) + line.quantity;
          const next = available > 0 ? Math.min(sum, available) : sum;
          if (next < sum) adjusted = true;
          await tx.cartItem.upsert({
            where: { accountId_productId: { accountId: user.id, productId: line.productId } },
            create: { accountId: user.id, productId: line.productId, quantity: next },
            update: { quantity: next },
          });
        }
      });
    }
    const view = await this.get(user);
    return { ...view, adjusted };
  }

  private findProduct(productId: string) {
    return this.prisma.product.findUnique({ where: { id: productId }, select: productSelect });
  }

  /**
   * Groups lines by workshop and moves the ones that cannot be bought to "Không khả dụng" (BR-4, BR-5).
   * Account carts are sorted by workshop then product name; guest carts keep the browser order.
   */
  private async buildView(
    lines: RawLine[],
    viewerShopId: string | null,
    sort: boolean,
  ): Promise<CartView> {
    const ids = lines.map((l) => l.productId);
    const [products, images] = ids.length
      ? await Promise.all([
          this.prisma.product.findMany({ where: { id: { in: ids } }, select: productSelect }),
          this.prisma.asset.findMany({
            where: { ownerKind: 'PRODUCT', ownerId: { in: ids } },
            orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          }),
        ])
      : [[], []];
    const byId = new Map(products.map((p) => [p.id, p]));
    const firstImage = new Map<string, (typeof images)[number]>();
    for (const img of images) {
      if (img.ownerId && !firstImage.has(img.ownerId)) firstImage.set(img.ownerId, img);
    }

    const views: CartLineView[] = [];
    for (const line of lines) {
      const p = byId.get(line.productId);
      if (!p) continue;
      const reason = unavailableReason(p, viewerShopId);
      const capped = !reason && line.quantity > p.availableQty;
      const img = firstImage.get(p.id);
      const view = img ? this.assets.toView(img) : null;
      views.push({
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: Number(p.price ?? 0),
        availableQty: Math.max(0, p.availableQty),
        quantity: capped ? p.availableQty : line.quantity,
        image: view ? { url: view.url, thumbnailUrl: view.thumbnailUrl } : null,
        shop: { id: p.shop.id, name: p.shop.name, slug: p.shop.slug },
        unavailableReason: reason,
        adjusted: capped,
      });
    }
    if (sort) {
      const collator = new Intl.Collator('vi');
      views.sort(
        (a, b) => collator.compare(a.shop.name, b.shop.name) || collator.compare(a.name, b.name),
      );
    }

    const groups = new Map<string, CartView['groups'][number]>();
    const unavailable: CartLineView[] = [];
    for (const line of views) {
      if (line.unavailableReason) {
        unavailable.push(line);
        continue;
      }
      const group = groups.get(line.shop.id) ?? { shop: line.shop, items: [] };
      group.items.push(line);
      groups.set(line.shop.id, group);
    }
    return { groups: [...groups.values()], unavailable, lineCount: views.length };
  }
}

/** BR-9: Admin accounts have no cart (Alt-10). */
export function assertCanBuy(user: AuthenticatedUser) {
  if (user.accountType === AccountType.ADMIN || user.accountType === AccountType.SUPER_ADMIN) {
    throw new BusinessException(
      CartError.ADMIN,
      'Tài khoản quản trị không dùng được chức năng mua hàng.',
      HttpStatus.FORBIDDEN,
    );
  }
}

function isForSale(p: CartProduct) {
  return (
    p.kind === ProductKind.READY && p.visibility === ProductVisibility.PUBLISHED && p.price !== null
  );
}

/** BR-5 reason for a line already in the cart; null when it can be bought now. */
export function unavailableReason(p: CartProduct, viewerShopId: string | null): string | null {
  if (viewerShopId && p.shop.id === viewerShopId) return UnavailableReason.OWN_SHOP;
  if (!isForSale(p)) return UnavailableReason.NOT_FOR_SALE;
  if (p.shop.status !== ShopStatus.ACTIVE) return UnavailableReason.SHOP_PAUSED;
  if (p.availableQty <= 0) return UnavailableReason.OUT_OF_STOCK;
  return null;
}

/** BR-2 check before adding (Alt-04); null when the product can be added. */
function addBlockReason(p: CartProduct, viewerShopId: string | null): string | null {
  if (viewerShopId && p.shop.id === viewerShopId) return AddBlockReason.OWN_SHOP;
  if (p.kind === ProductKind.CUSTOM_ONLY) return AddBlockReason.CUSTOM_ONLY;
  if (!isForSale(p)) return AddBlockReason.NOT_FOR_SALE;
  if (p.shop.status !== ShopStatus.ACTIVE) return AddBlockReason.SHOP_PAUSED;
  if (p.availableQty <= 0) return AddBlockReason.OUT_OF_STOCK;
  return null;
}

/** Whole number ≥ 1, else null (Alt-03). */
export function parseQuantity(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 ? value : null;
}

/** Drops malformed lines and sums duplicates from a browser cart. */
function normalizeLines(items: { productId: string; quantity: unknown }[]): RawLine[] {
  const merged = new Map<string, number>();
  for (const item of items.slice(0, MAX_CART_LINES)) {
    const qty = parseQuantity(item.quantity);
    if (qty === null) continue;
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + qty);
  }
  return [...merged].map(([productId, quantity]) => ({ productId, quantity }));
}

function overStock(productId: string, available: number, quantity: number) {
  return new BusinessException(
    CartError.OVER_STOCK,
    `Chỉ còn ${available} sản phẩm. Số lượng trong giỏ đã được điều chỉnh.`,
    HttpStatus.CONFLICT,
    { productId, available, quantity },
  );
}

function invalidQuantity(available: number) {
  return new BusinessException(
    CartError.INVALID_QUANTITY,
    `Số lượng phải là số nguyên từ 1 đến ${Math.max(1, available)}.`,
    HttpStatus.UNPROCESSABLE_ENTITY,
    { available },
  );
}
