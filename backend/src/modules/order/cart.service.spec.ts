import { AccountType, ProductKind, ProductVisibility, ShopStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { CartService, parseQuantity } from './cart.service';

interface FakeProduct {
  id: string;
  slug: string;
  name: string;
  kind: ProductKind;
  price: bigint | null;
  availableQty: number;
  visibility: ProductVisibility;
  shop: { id: string; name: string; slug: string; status: ShopStatus };
}

const SHOP_A = { id: 'shop-a', name: 'Xưởng An', slug: 'xuong-an', status: ShopStatus.ACTIVE };
const SHOP_B = { id: 'shop-b', name: 'Xưởng Bình', slug: 'xuong-binh', status: ShopStatus.ACTIVE };

const product = (id: string, patch: Partial<FakeProduct> = {}): FakeProduct => ({
  id,
  slug: id,
  name: `Sản phẩm ${id}`,
  kind: ProductKind.READY,
  price: 250000n,
  availableQty: 10,
  visibility: ProductVisibility.PUBLISHED,
  shop: SHOP_A,
  ...patch,
});

const buyer = (patch: Partial<AuthenticatedUser> = {}): AuthenticatedUser => ({
  id: 'acc-1',
  email: 'buyer@vcraft.vn',
  fullName: 'Người Mua',
  accountType: AccountType.BUYER,
  adminStatus: null,
  adminGrants: [],
  shopId: null,
  sellerApplicationStatus: null,
  sessionId: 's-1',
  ...patch,
});

/** In-memory cart_items + products, enough for CartService. */
function setup(products: FakeProduct[], cart: Record<string, number> = {}) {
  const items = new Map(Object.entries(cart));
  const byId = new Map(products.map((p) => [p.id, p]));
  const key = (where: { accountId_productId: { productId: string } }) =>
    where.accountId_productId.productId;
  const cartItem = {
    findMany: jest.fn(({ where }: { where: { productId?: { in: string[] } } }) =>
      Promise.resolve(
        [...items]
          .filter(([id]) => !where.productId || where.productId.in.includes(id))
          .map(([productId, quantity]) => ({ productId, quantity })),
      ),
    ),
    findUnique: jest.fn(({ where }) => {
      const q = items.get(key(where));
      return Promise.resolve(q === undefined ? null : { productId: key(where), quantity: q });
    }),
    update: jest.fn(({ where, data }) => {
      items.set(key(where), data.quantity);
      return Promise.resolve({});
    }),
    upsert: jest.fn(({ where, create, update }) => {
      items.set(key(where), items.has(key(where)) ? update.quantity : create.quantity);
      return Promise.resolve({});
    }),
    deleteMany: jest.fn(({ where }) => {
      items.delete(where.productId);
      return Promise.resolve({ count: 1 });
    }),
  };
  const prisma = {
    cartItem,
    product: {
      findUnique: jest.fn(({ where }) => Promise.resolve(byId.get(where.id) ?? null)),
      findMany: jest.fn(({ where }) =>
        Promise.resolve(where.id.in.map((id: string) => byId.get(id)).filter(Boolean)),
      ),
    },
    asset: { findMany: jest.fn(() => Promise.resolve([])) },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn({ cartItem })),
  };
  const assets = { toView: jest.fn() };
  const service = new CartService(
    prisma as unknown as PrismaService,
    assets as unknown as AssetsService,
  );
  return { service, items, byId };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { code?: string }) => e.code,
  );

describe('CartService (UC-30)', () => {
  it('TC-30.1: adds one unit, keeps stock untouched, returns the current price', async () => {
    const { service, items, byId } = setup([product('p1')]);
    const view = await service.add(buyer(), 'p1', undefined);
    expect(items.get('p1')).toBe(1);
    expect(byId.get('p1')!.availableQty).toBe(10);
    expect(view.groups[0].items[0]).toMatchObject({ quantity: 1, price: 250000 });
    await service.setQuantity(buyer(), 'p1', 2);
    expect(items.get('p1')).toBe(2);
  });

  it('TC-30.2: groups lines by workshop', async () => {
    const { service } = setup([product('p1'), product('p2', { shop: SHOP_B })], { p1: 1, p2: 1 });
    const view = await service.get(buyer());
    expect(view.groups.map((g) => g.shop.id)).toEqual(['shop-a', 'shop-b']);
    expect(view.lineCount).toBe(2);
  });

  it('TC-30.4: adding past the stock caps at the stock, then refuses with ERR-UC30-01', async () => {
    const { service, items } = setup([product('p1', { availableQty: 4 })], { p1: 3 });
    await service.add(buyer(), 'p1', undefined);
    expect(items.get('p1')).toBe(4);
    expect(await codeOf(service.add(buyer(), 'p1', undefined))).toBe('ERR-UC30-01');
    expect(items.get('p1')).toBe(4);
  });

  it('TC-30.4: adding several at once past the stock saves the stock and reports ERR-UC30-01', async () => {
    const { service, items } = setup([product('p1', { availableQty: 4 })], { p1: 1 });
    expect(await codeOf(service.add(buyer(), 'p1', 10))).toBe('ERR-UC30-01');
    expect(items.get('p1')).toBe(4);
  });

  it('TC-30.5: opening the cart lowers a quantity above the stock and saves it', async () => {
    const { service, items } = setup([product('p1', { availableQty: 2 }), product('p2')], {
      p1: 5,
      p2: 3,
    });
    const view = await service.get(buyer());
    const line = view.groups[0].items.find((l) => l.productId === 'p1')!;
    expect(line).toMatchObject({ quantity: 2, adjusted: true });
    expect(items.get('p1')).toBe(2);
    expect(items.get('p2')).toBe(3);
  });

  it.each([0, -1, 1.5, 'abc', '2', null])(
    'TC-30.6: quantity %p is refused with ERR-UC30-02 and the old one kept',
    async (bad) => {
      const { service, items } = setup([product('p1')], { p1: 2 });
      expect(await codeOf(service.setQuantity(buyer(), 'p1', bad))).toBe('ERR-UC30-02');
      expect(items.get('p1')).toBe(2);
    },
  );

  it('TC-30.6: setting above the stock saves the stock with ERR-UC30-01', async () => {
    const { service, items } = setup([product('p1', { availableQty: 3 })], { p1: 1 });
    expect(await codeOf(service.setQuantity(buyer(), 'p1', 9))).toBe('ERR-UC30-01');
    expect(items.get('p1')).toBe(3);
  });

  it.each([
    ['paused workshop', { shop: { ...SHOP_A, status: ShopStatus.PAUSED } }, 'xưởng đang tạm ngừng'],
    ['custom-only product', { kind: ProductKind.CUSTOM_ONLY }, 'chỉ nhận đặt riêng'],
    ['hidden product', { visibility: ProductVisibility.HIDDEN }, 'không còn bán'],
    ['sold out', { availableQty: 0 }, 'đã hết hàng'],
  ])('TC-30.7, TC-30.8: %s cannot be added (ERR-UC30-03)', async (_l, patch, reason) => {
    const { service, items } = setup([product('p1', patch as Partial<FakeProduct>)]);
    await expect(service.add(buyer(), 'p1', undefined)).rejects.toMatchObject({
      code: 'ERR-UC30-03',
      message: expect.stringContaining(reason),
    });
    expect(items.size).toBe(0);
  });

  it("TC-30.8: an artisan cannot add their own workshop's product", async () => {
    const { service } = setup([product('p1')]);
    await expect(
      service.add(buyer({ accountType: AccountType.ARTISAN, shopId: 'shop-a' }), 'p1', undefined),
    ).rejects.toMatchObject({
      code: 'ERR-UC30-03',
      details: { reason: 'đây là sản phẩm của xưởng bạn' },
    });
  });

  it('unknown product id cannot be added (ERR-UC30-03)', async () => {
    const { service } = setup([]);
    expect(await codeOf(service.add(buyer(), 'missing', undefined))).toBe('ERR-UC30-03');
  });

  it('TC-30.9: sold out, hidden and paused lines go to "Không khả dụng" with their reason', async () => {
    const { service } = setup(
      [
        product('p1', { availableQty: 0 }),
        product('p2', { visibility: ProductVisibility.HIDDEN }),
        product('p3', { shop: { ...SHOP_B, status: ShopStatus.PAUSED } }),
        product('p4'),
      ],
      { p1: 1, p2: 1, p3: 1, p4: 1 },
    );
    const view = await service.get(buyer());
    expect(view.groups.flatMap((g) => g.items).map((l) => l.productId)).toEqual(['p4']);
    expect(
      Object.fromEntries(view.unavailable.map((l) => [l.productId, l.unavailableReason])),
    ).toEqual({
      p1: 'Hết hàng',
      p2: 'Sản phẩm không còn bán',
      p3: 'Xưởng đang tạm ngừng nhận giao dịch mới',
    });
    expect(view.lineCount).toBe(4);
  });

  it('TC-30.10: a restocked line goes back to its workshop group', async () => {
    const { service, byId } = setup([product('p1', { availableQty: 0 })], { p1: 1 });
    expect((await service.get(buyer())).unavailable).toHaveLength(1);
    byId.get('p1')!.availableQty = 5;
    const view = await service.get(buyer());
    expect(view.unavailable).toHaveLength(0);
    expect(view.groups[0].items[0].productId).toBe('p1');
  });

  it('TC-30.11, TC-30.12: removing the last line leaves an empty cart', async () => {
    const { service } = setup([product('p1'), product('p2', { shop: SHOP_B })], { p1: 1, p2: 1 });
    let view = await service.remove(buyer(), 'p2');
    expect(view.groups).toHaveLength(1);
    view = await service.remove(buyer(), 'p1');
    expect(view).toEqual({ groups: [], unavailable: [], lineCount: 0 });
  });

  it.each([AccountType.ADMIN, AccountType.SUPER_ADMIN])(
    'TC-30.15: %s has no cart (ERR-UC30-05)',
    async (accountType) => {
      const { service } = setup([product('p1')]);
      const admin = buyer({ accountType });
      expect(await codeOf(service.get(admin))).toBe('ERR-UC30-05');
      expect(await codeOf(service.add(admin, 'p1', undefined))).toBe('ERR-UC30-05');
      expect(await codeOf(service.merge(admin, []))).toBe('ERR-UC30-05');
    },
  );

  it('TC-30.16: merge adds same products up, capped at the stock, and says so', async () => {
    const { service, items } = setup(
      [product('p1', { availableQty: 3 }), product('p2'), product('p3', { availableQty: 0 })],
      { p1: 1 },
    );
    const view = await service.merge(buyer(), [
      { productId: 'p1', quantity: 5 },
      { productId: 'p2', quantity: 2 },
      { productId: 'p3', quantity: 1 },
      { productId: 'gone', quantity: 1 },
      { productId: 'p2', quantity: 'x' },
    ]);
    expect(Object.fromEntries(items)).toEqual({ p1: 3, p2: 2, p3: 1 });
    expect(view.adjusted).toBe(true);
    expect(view.unavailable.map((l) => l.productId)).toEqual(['p3']);
  });

  it("TC-30.17: merge keeps own-workshop lines in 'Không khả dụng'", async () => {
    const { service, items } = setup([product('p1')]);
    const view = await service.merge(
      buyer({ accountType: AccountType.ARTISAN, shopId: 'shop-a' }),
      [{ productId: 'p1', quantity: 1 }],
    );
    expect(items.get('p1')).toBe(1);
    expect(view.unavailable[0].unavailableReason).toBe('Sản phẩm của xưởng bạn');
    expect(view.adjusted).toBe(false);
  });

  it('TC-30.19: the cart always shows the current price', async () => {
    const { service, byId } = setup([product('p1')], { p1: 2 });
    byId.get('p1')!.price = 270000n;
    expect((await service.get(buyer())).groups[0].items[0].price).toBe(270000);
  });

  it('preview prices a guest cart in browser order without saving, capping over-stock lines', async () => {
    const { service, items } = setup([
      product('p1', { availableQty: 2 }),
      product('p2', { shop: SHOP_B }),
    ]);
    const view = await service.preview([
      { productId: 'p2', quantity: 1 },
      { productId: 'p1', quantity: 5 },
    ]);
    expect(view.groups.map((g) => g.shop.id)).toEqual(['shop-b', 'shop-a']);
    expect(view.groups[1].items[0]).toMatchObject({ quantity: 2, adjusted: true });
    expect(items.size).toBe(0);
  });

  it('parseQuantity accepts whole numbers from 1 only', () => {
    expect([1, 7, 0, -2, 2.5, '3', NaN, undefined].map(parseQuantity)).toEqual([
      1,
      7,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});
