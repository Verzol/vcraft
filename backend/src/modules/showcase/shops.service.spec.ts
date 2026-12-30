import { ValidationPipe } from '@nestjs/common';
import { ProductKind, ShopStatus, VisitMode } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { ListShopsQueryDto } from './dto/list-shops.dto';
import { ShopsService } from './shops.service';

const SHOP_ID = '11111111-1111-4111-8111-111111111111';
const CATEGORY_ID = '22222222-2222-4222-8222-222222222222';
const owner = { id: 'acc-1' } as AuthenticatedUser;
const buyer = { id: 'acc-2' } as AuthenticatedUser;
const admin = { id: 'acc-3', accountType: 'ADMIN', adminStatus: 'ACTIVE' } as AuthenticatedUser;
const superAdmin = { ...admin, id: 'acc-4', accountType: 'SUPER_ADMIN' } as AuthenticatedUser;
const lockedAdmin = { ...admin, id: 'acc-5', adminStatus: 'LOCKED' } as AuthenticatedUser;

const product = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  slug: `sp-${id}`,
  name: `Sản phẩm ${id}`,
  kind: ProductKind.READY,
  price: 250000n,
  availableQty: 3,
  ...over,
});
const shopRow = (over: Record<string, unknown> = {}) => ({
  id: SHOP_ID,
  ownerId: 'acc-1',
  applicationId: 'app-1',
  slug: 'xuong-may-tre-binh-an',
  name: 'Xưởng mây tre Bình An',
  address: 'Thôn Phú Vinh',
  status: ShopStatus.ACTIVE,
  startedYear: 1985,
  story: 'Ba đời làm mây tre.',
  publicPhones: ['0912345678'],
  visitMode: VisitMode.ALWAYS_ON,
  weeklyHours: [],
  closures: [],
  certificates: [],
  deliveryOptions: [],
  ...over,
});
const image = (id: string) => ({ id, url: `/${id}`, thumbnailUrl: null });
const asset = (id: string, ownerKind: string, ownerId: string, purpose = 'GALLERY') => ({
  id,
  ownerKind,
  ownerId,
  purpose,
  originalFilename: 'private-name.jpg',
});

async function expectError(promise: Promise<unknown>, code: string, status: number) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(BusinessException);
  expect((err as BusinessException).code).toBe(code);
  expect((err as BusinessException).getStatus()).toBe(status);
}

describe('ShopsService (UC-08)', () => {
  let service: ShopsService;
  let db: {
    shop: { findUnique: jest.Mock; findMany: jest.Mock; count: jest.Mock };
    category: { findMany: jest.Mock };
    product: { findMany: jest.Mock; count: jest.Mock };
    asset: { findMany: jest.Mock };
    $queryRaw: jest.Mock;
  };
  let images: ReturnType<typeof asset>[];

  beforeEach(() => {
    images = [];
    db = {
      shop: {
        findUnique: jest.fn().mockResolvedValue(shopRow()),
        findMany: jest.fn().mockResolvedValue([shopRow()]),
        count: jest.fn().mockResolvedValue(1),
      },
      category: { findMany: jest.fn().mockResolvedValue([]) },
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      asset: {
        findMany: jest
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve(
              images.filter(
                (a) => a.ownerKind === where.ownerKind && where.ownerId.in.includes(a.ownerId),
              ),
            ),
          ),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: SHOP_ID }]),
    };
    const assets = {
      toView: (a: { id: string }) => ({ ...a, url: `/${a.id}`, thumbnailUrl: null }),
    };
    service = new ShopsService(db as unknown as PrismaService, assets as unknown as AssetsService);
  });

  describe('GET /shops', () => {
    const where = () => db.shop.findMany.mock.lastCall![0].where.AND;

    it('lists opened shops only, paused included, newest first, 12 per page (BR-1, BR-2, BR-12)', async () => {
      db.shop.count.mockResolvedValue(13);
      const result = await service.list({ page: 2 });
      expect(where()).toEqual([{ status: { in: ['ACTIVE', 'PAUSED'] } }]);
      expect(db.shop.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 12,
          take: 12,
          orderBy: [{ firstOpenedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
        }),
      );
      expect(result).toMatchObject({ page: 2, limit: 12, total: 13, totalPages: 2 });
    });

    it('TC-8.14: a card carries no category and no private field', async () => {
      images = [asset('img-1', 'SHOP', SHOP_ID, 'AVATAR')];
      const { items } = await service.list({});
      expect(items).toEqual([
        {
          id: SHOP_ID,
          slug: 'xuong-may-tre-binh-an',
          name: 'Xưởng mây tre Bình An',
          status: 'ACTIVE',
          summary: 'Ba đời làm mây tre.',
          cover: image('img-1'),
          isVisitingOpen: true,
        },
      ]);
    });

    it('TC-8.18: a card shows the first photo, else the avatar, and a short story (BR-14)', async () => {
      images = [
        asset('avatar', 'SHOP', SHOP_ID, 'AVATAR'),
        asset('photo-1', 'SHOP', SHOP_ID),
        asset('photo-2', 'SHOP', SHOP_ID),
      ];
      const story = `Dòng đầu.\n\n${'mây tre '.repeat(60)}`;
      db.shop.findMany.mockResolvedValue([shopRow({ story }), shopRow({ id: 's2', story: ' ' })]);
      const [first, second] = (await service.list({})).items;
      expect(first.cover).toEqual(image('photo-1'));
      expect(first.summary).toMatch(/^Dòng đầu\. mây tre .*(mây|tre)…$/);
      expect(first.summary!.length).toBeLessThanOrEqual(161);
      expect(second).toMatchObject({ cover: null, summary: null });
    });

    it('TC-8.7: filters by listed products of the category (BR-3)', async () => {
      await service.list({ categoryId: CATEGORY_ID });
      expect(where()).toContainEqual({
        products: {
          some: {
            categoryId: CATEGORY_ID,
            visibility: 'PUBLISHED',
            category: { status: 'PUBLISHED' },
          },
        },
      });
    });

    it('TC-8.8: the visiting filter keeps a paused shop that is receiving visitors (BR-4)', async () => {
      db.shop.findMany.mockResolvedValueOnce([
        shopRow({ id: 'open', status: ShopStatus.PAUSED }),
        shopRow({ id: 'outside-hours', visitMode: VisitMode.SCHEDULED }),
      ]);
      await service.list({ visiting: 'true' });
      expect(where()).toContainEqual({ id: { in: ['open'] } });
    });

    it('combines the name search with the other filters and escapes wildcards (BR-8)', async () => {
      await service.list({ q: '50%_!', visiting: 'false' });
      expect(db.$queryRaw.mock.lastCall![1]).toBe('%50!%!_!!%');
      expect(where()).toEqual([
        { status: { in: ['ACTIVE', 'PAUSED'] } },
        { id: { in: [SHOP_ID] } },
      ]);
    });

    it('TC-8.4: a failure is reported as ERR-UC08-02 (Alt-03)', async () => {
      db.shop.count.mockRejectedValue(new Error('db down'));
      await expectError(service.list({}), 'ERR-UC08-02', 500);
    });
  });

  describe('GET /shops query', () => {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });
    const parse = (query: Record<string, unknown>) =>
      pipe.transform(query, { type: 'query', metatype: ListShopsQueryDto });

    it('trims the keyword, composes accents and reads numbers', async () => {
      const query = { q: '  Bình An\0 '.normalize('NFD'), visiting: 'true', page: '2' };
      await expect(parse(query)).resolves.toEqual({ q: 'Bình An', visiting: 'true', page: 2 });
    });

    it.each([
      { q: 'x'.repeat(101) },
      { q: ['a', 'b'] },
      { categoryId: 'den' },
      { visiting: 'yes' },
      { page: '0' },
      { limit: '51' },
    ])('refuses %j', async (query) => {
      await expect(parse(query)).rejects.toThrow();
    });
  });

  describe('GET /shops/{slugOrId}', () => {
    it('TC-8.10: finds a shop by slug, and by id', async () => {
      await service.get('xuong-may-tre-binh-an', null);
      expect(db.shop.findUnique.mock.lastCall![0].where).toEqual({ slug: 'xuong-may-tre-binh-an' });
      await service.get(SHOP_ID, null);
      expect(db.shop.findUnique.mock.lastCall![0].where).toEqual({ id: SHOP_ID });
    });

    it('TC-8.1, TC-8.9, TC-8.14: returns the public content only', async () => {
      images = [
        asset('avatar', 'SHOP', SHOP_ID, 'AVATAR'),
        asset('photo', 'SHOP', SHOP_ID),
        asset('cert-img', 'CERTIFICATE', 'cert-1'),
      ];
      db.shop.findUnique.mockResolvedValue(
        shopRow({
          certificates: [{ id: 'cert-1', title: 'OCOP', verification: 'VERIFIED', version: 2 }],
          deliveryOptions: [
            { method: 'SHOP_DELIVERY', enabled: true, fee: 30000n },
            { method: 'PICKUP', enabled: true, fee: 0n },
          ],
        }),
      );
      db.category.findMany.mockResolvedValue([{ id: 'c-1', name: 'Đèn' }]);
      const view = await service.get('xuong-may-tre-binh-an', buyer);

      expect(db.category.findMany.mock.lastCall![0].where).toEqual({
        status: 'PUBLISHED',
        products: { some: { shopId: SHOP_ID, visibility: 'PUBLISHED' } },
      });
      expect(view).toEqual({
        id: SHOP_ID,
        slug: 'xuong-may-tre-binh-an',
        name: 'Xưởng mây tre Bình An',
        address: 'Thôn Phú Vinh',
        status: 'ACTIVE',
        startedYear: 1985,
        story: 'Ba đời làm mây tre.',
        publicPhones: ['0912345678'],
        avatar: image('avatar'),
        photos: [image('photo')],
        certificates: [
          { id: 'cert-1', title: 'OCOP', verification: 'VERIFIED', images: [image('cert-img')] },
        ],
        deliveryOptions: [
          { method: 'PICKUP', fee: 0 },
          { method: 'SHOP_DELIVERY', fee: 30000 },
        ],
        isVisitingOpen: true,
        isOwner: false,
        categories: [{ id: 'c-1', name: 'Đèn' }],
      });
    });

    it('TC-8.5: a paused shop stays public (BR-2)', async () => {
      db.shop.findUnique.mockResolvedValue(shopRow({ status: ShopStatus.PAUSED }));
      await expect(service.get(SHOP_ID, null)).resolves.toMatchObject({ status: 'PAUSED' });
    });

    it('TC-8.3, TC-8.6: a shop being prepared is hidden from everyone but its owner (BR-1)', async () => {
      db.shop.findUnique.mockResolvedValue(shopRow({ status: ShopStatus.PREPARING }));
      await expect(service.get(SHOP_ID, owner)).resolves.toMatchObject({
        status: 'PREPARING',
        isOwner: true,
      });
      await expectError(service.get(SHOP_ID, null), 'ERR-UC08-01', 404);
      await expectError(service.get(SHOP_ID, buyer), 'ERR-UC08-01', 404);
    });

    it('TC-8.19: every active admin opens a shop being prepared (BR-1, Alt-07)', async () => {
      db.shop.findUnique.mockResolvedValue(shopRow({ status: ShopStatus.PREPARING }));
      for (const user of [admin, superAdmin]) {
        await expect(service.get(SHOP_ID, user)).resolves.toMatchObject({
          status: 'PREPARING',
          isOwner: false,
        });
        await expect(service.products(SHOP_ID, user, {})).resolves.toMatchObject({ total: 0 });
      }
      await expectError(service.get(SHOP_ID, lockedAdmin), 'ERR-UC08-01', 404);
    });

    it('an unknown or malformed address gets ERR-UC08-01', async () => {
      db.shop.findUnique.mockResolvedValue(null);
      await expectError(service.get('khong-co', null), 'ERR-UC08-01', 404);
      db.shop.findUnique.mockClear();
      await expectError(service.get('a\0b', null), 'ERR-UC08-01', 404);
      expect(db.shop.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('GET /shops/{slugOrId}/products', () => {
    it('TC-8.17: pages listed products, newest first, 12 per page (BR-13)', async () => {
      images = [asset('p1-a', 'PRODUCT', 'p1'), asset('p1-b', 'PRODUCT', 'p1')];
      db.product.count.mockResolvedValue(25);
      db.product.findMany.mockResolvedValue([
        product('p1'),
        product('p2', { kind: 'CUSTOM_ONLY', price: null }),
      ]);
      const result = await service.products(SHOP_ID, null, { page: 2 });
      expect(db.product.findMany).toHaveBeenCalledWith({
        where: { shopId: SHOP_ID, visibility: 'PUBLISHED' },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: 12,
        take: 12,
      });
      expect(result).toEqual({
        items: [
          {
            id: 'p1',
            slug: 'sp-p1',
            name: 'Sản phẩm p1',
            kind: 'READY',
            price: 250000,
            availableQty: 3,
            image: image('p1-a'),
          },
          expect.objectContaining({ id: 'p2', price: null, image: null }),
        ],
        page: 2,
        limit: 12,
        total: 25,
        totalPages: 3,
      });
    });

    it('hides the products of a shop being prepared from guests and buyers (BR-1)', async () => {
      db.shop.findUnique.mockResolvedValue(shopRow({ status: ShopStatus.PREPARING }));
      await expectError(service.products(SHOP_ID, buyer, {}), 'ERR-UC08-01', 404);
      expect(db.product.findMany).not.toHaveBeenCalled();
      await expect(service.products(SHOP_ID, owner, {})).resolves.toMatchObject({ total: 0 });
    });
  });
});
