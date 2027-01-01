import {
  AccountType,
  CategoryStatus,
  DeliveryMethod,
  ProductKind,
  ProductVisibility,
  ShopStatus,
} from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { CreateProductDto, UpdateProductDto } from './dto/seller-product.dto';
import { SellerProductsService } from './seller-products.service';

const artisan: AuthenticatedUser = {
  id: 'acc-1',
  email: 'artisan@vcraft.vn',
  fullName: 'Nguyễn Văn Vinh',
  accountType: AccountType.ARTISAN,
  adminStatus: null,
  adminGrants: [],
  shopId: 'shop-1',
  sellerApplicationStatus: null,
  sessionId: 'ses-1',
};
const { DRAFT, PUBLISHED, HIDDEN } = ProductVisibility;
const { READY, CUSTOM_ONLY } = ProductKind;

const productRow = (over: Record<string, unknown> = {}) => ({
  id: 'p-1',
  shopId: 'shop-1',
  categoryId: 'cat-1',
  name: 'Giỏ mây',
  slug: 'gio-may',
  description: 'Giỏ mây đan tay.',
  kind: READY as ProductKind,
  price: BigInt(250000) as bigint | null,
  availableQty: 10,
  visibility: DRAFT as ProductVisibility,
  everPublished: false,
  weightGram: null,
  lengthCm: null,
  widthCm: null,
  heightCm: null,
  createdAt: new Date(),
  category: null,
  ...over,
});
const upload = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  ownerKind: 'PRODUCT',
  ownerId: null,
  uploadedById: 'acc-1',
  mime: 'image/png',
  ...over,
});
const full: CreateProductDto = {
  name: 'Giỏ mây',
  kind: READY,
  categoryId: 'cat-1',
  description: 'Giỏ mây đan tay.',
  price: 250000,
  availableQty: 10,
  imageAssetIds: ['img-1'],
};

describe('SellerProductsService (UC-09)', () => {
  let service: SellerProductsService;
  let stored: ReturnType<typeof productRow>;
  let uploads: ReturnType<typeof upload>[];
  let methods: DeliveryMethod[];
  let categoryStatus: CategoryStatus;
  type Table = Record<string, jest.Mock>;
  let db: Record<'shop' | 'product' | 'category' | 'deliveryOption' | 'asset' | 'lot', Table> & {
    $queryRaw: jest.Mock;
    $transaction: jest.Mock;
  };

  const create = (over: CreateProductDto = {}) => service.create(artisan, { ...full, ...over });
  const update = (dto: UpdateProductDto) => service.update(artisan, 'p-1', dto);
  const saved = () => db.product.update.mock.calls[0][0].data;
  const errorOf = async (promise: Promise<unknown>) => {
    const err = await promise.then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(BusinessException);
    expect(db.product.create).not.toHaveBeenCalled();
    expect(db.product.update).not.toHaveBeenCalled();
    expect(db.product.delete).not.toHaveBeenCalled();
    return err as BusinessException;
  };

  beforeEach(() => {
    stored = productRow();
    uploads = [upload('img-1')];
    methods = [DeliveryMethod.PICKUP];
    categoryStatus = CategoryStatus.PUBLISHED;
    db = {
      shop: {
        findUnique: jest.fn().mockResolvedValue({ id: 'shop-1', status: ShopStatus.ACTIVE }),
      },
      product: {
        findFirst: jest.fn(() => Promise.resolve(stored)),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'p-1' }),
        update: jest.fn(),
        delete: jest.fn(),
      },
      category: { findUnique: jest.fn(() => Promise.resolve({ status: categoryStatus })) },
      deliveryOption: {
        findMany: jest.fn(() => Promise.resolve(methods.map((method) => ({ method })))),
      },
      asset: {
        findMany: jest.fn(({ where }) =>
          Promise.resolve(where.id?.in ? uploads.filter((u) => where.id.in.includes(u.id)) : []),
        ),
        count: jest.fn().mockResolvedValue(1),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      lot: { count: jest.fn().mockResolvedValue(0) },
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(),
    };
    db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
    service = new SellerProductsService(
      db as unknown as PrismaService,
      { toView: (a: unknown) => a } as unknown as AssetsService,
    );
  });

  describe('POST', () => {
    it('TC-9.1, 9.16: a draft needs only a name and a type', async () => {
      await service.create(artisan, { name: '  Giỏ mây  ', kind: READY });
      const { data } = db.product.create.mock.calls[0][0];
      expect(data).toMatchObject({
        shopId: 'shop-1',
        name: 'Giỏ mây',
        slug: 'gio-may',
        visibility: DRAFT,
        categoryId: null,
        price: null,
        availableQty: 0,
      });
      expect(data.everPublished).toBeUndefined();
    });

    it('publishes directly and marks the product as ever published', async () => {
      await create({ visibility: PUBLISHED });
      expect(db.product.create.mock.calls[0][0].data).toMatchObject({
        visibility: PUBLISHED,
        everPublished: true,
        price: BigInt(250000),
      });
    });

    it('TC-9.2: reports every invalid field at once', async () => {
      const err = await errorOf(
        create({ name: ' ', price: 0, availableQty: 1.5, weightGram: -1, description: null }),
      );
      expect(err.code).toBe('ERR-UC09-01');
      expect(err.details).toEqual({
        fields: {
          name: 'required',
          price: 'invalid',
          availableQty: 'invalid',
          weightGram: 'invalid',
        },
      });
    });

    it('refuses a hidden category and a product created as Ẩn', async () => {
      categoryStatus = CategoryStatus.HIDDEN;
      const err = await errorOf(create({ visibility: HIDDEN }));
      expect(err.details).toEqual({ fields: { categoryId: 'invalid', visibility: 'invalid' } });
    });

    it('TC-9.3: refuses more than 10 images, repeated ones and those of someone else', async () => {
      const many = Array.from({ length: 11 }, (_, i) => `img-${i}`);
      expect((await errorOf(create({ imageAssetIds: many }))).code).toBe('ERR-UC09-02');
      expect((await errorOf(create({ imageAssetIds: ['img-1', 'img-1'] }))).code).toBe(
        'ERR-UC09-02',
      );
      for (const over of [
        { uploadedById: 'acc-2' },
        { ownerId: 'p-other' },
        { ownerKind: 'SHOP' },
        { mime: 'application/pdf' },
      ]) {
        uploads = [upload('img-1', over)];
        expect((await errorOf(create())).code).toBe('ERR-UC09-02');
      }
    });

    it('TC-9.4: lists everything missing before publishing', async () => {
      const err = await errorOf(
        service.create(artisan, { name: 'Giỏ', kind: READY, visibility: PUBLISHED }),
      );
      expect(err.code).toBe('ERR-UC09-03');
      expect(err.details).toEqual({
        missing: ['category', 'description', 'images', 'price', 'availableQty'],
      });
      expect(err.message).toBe(
        'Chưa thể hiển thị. Vui lòng bổ sung: phân loại, mô tả, ảnh sản phẩm, giá, số lượng còn bán.',
      );
    });

    it('asks for weight and size only when GHN is on', async () => {
      methods = [DeliveryMethod.PICKUP, DeliveryMethod.GHN];
      const err = await errorOf(create({ visibility: PUBLISHED, lengthCm: 10 }));
      expect(err.details).toEqual({ missing: ['weightGram', 'dimensions'] });
    });

    it('TC-9.12: a custom-only product drops price, stock and package size', async () => {
      methods = [];
      await create({ kind: CUSTOM_ONLY, weightGram: 5, visibility: PUBLISHED });
      expect(db.product.create.mock.calls[0][0].data).toMatchObject({
        kind: CUSTOM_ONLY,
        price: null,
        availableQty: 0,
        weightGram: null,
        visibility: PUBLISHED,
      });
    });

    it('BR-15: numbers a link that is taken', async () => {
      db.product.findMany.mockResolvedValue([{ slug: 'gio-may' }, { slug: 'gio-may-2' }]);
      await create();
      expect(db.product.create.mock.calls[0][0].data.slug).toBe('gio-may-3');
    });
  });

  describe('PATCH', () => {
    it('TC-9.10: a product of another shop is ERR-UC09-05', async () => {
      db.product.findFirst.mockResolvedValue(null);
      expect((await errorOf(update({ name: 'X' }))).code).toBe('ERR-UC09-05');
    });

    it('TC-9.6, 9.7: hides and shows again, but never goes back to draft', async () => {
      stored = productRow({ visibility: PUBLISHED, everPublished: true });
      await update({ visibility: HIDDEN });
      expect(saved()).toMatchObject({ visibility: HIDDEN });
      db.product.update.mockClear();

      stored = productRow({ visibility: HIDDEN, everPublished: true });
      await update({ visibility: PUBLISHED });
      expect(saved()).toMatchObject({ visibility: PUBLISHED });
      db.product.update.mockClear();

      const err = await errorOf(update({ visibility: DRAFT }));
      expect(err.details).toEqual({ fields: { visibility: 'invalid' } });
    });

    it('a listed product cannot lose required information', async () => {
      stored = productRow({ visibility: PUBLISHED, everPublished: true });
      const err = await errorOf(update({ imageAssetIds: [], price: null }));
      expect(err.details).toEqual({ missing: ['images', 'price'] });
    });

    it('a category hidden meanwhile counts as missing when publishing', async () => {
      categoryStatus = CategoryStatus.HIDDEN;
      expect((await errorOf(update({ visibility: PUBLISHED }))).details).toEqual({
        missing: ['category'],
      });
      await update({ name: 'Giỏ mây mới', categoryId: 'cat-1' });
      expect(saved()).toMatchObject({ categoryId: 'cat-1' });
    });

    it.each([DRAFT, HIDDEN])('TC-9.21: listing a %s ready product needs delivery', async (from) => {
      stored = productRow({ visibility: from, everPublished: from === HIDDEN });
      methods = [DeliveryMethod.GHN];
      stored = { ...stored, weightGram: 1, lengthCm: 1, widthCm: 1, heightCm: 1 } as never;
      expect((await errorOf(update({ visibility: PUBLISHED }))).code).toBe('ERR-UC09-08');
    });

    it('TC-9.17, 9.19: a listed custom product becomes ready when it can be delivered', async () => {
      stored = productRow({
        kind: CUSTOM_ONLY,
        price: null,
        availableQty: 0,
        visibility: PUBLISHED,
        everPublished: true,
      });
      const dto = { kind: READY, price: 90000, availableQty: 3 };
      methods = [];
      expect((await errorOf(update(dto))).code).toBe('ERR-UC09-08');
      methods = [DeliveryMethod.SHOP_DELIVERY];
      expect((await errorOf(update({ kind: READY }))).details).toEqual({
        missing: ['price', 'availableQty'],
      });
      await update(dto);
      expect(saved()).toMatchObject({ kind: READY, price: BigInt(90000), availableQty: 3 });
    });

    it('TC-9.18: ready to custom only while it was never listed', async () => {
      stored = productRow({ visibility: HIDDEN, everPublished: true });
      expect((await errorOf(update({ kind: CUSTOM_ONLY }))).code).toBe('ERR-UC09-07');
      stored = productRow();
      await update({ kind: CUSTOM_ONLY });
      expect(saved()).toMatchObject({ kind: CUSTOM_ONLY, price: null, availableQty: 0 });
    });

    it('TC-9.22: a quantity edited from an old number is refused with the new one', async () => {
      stored = productRow({ availableQty: 8 });
      const err = await errorOf(update({ availableQty: 15, expectedAvailableQty: 10 }));
      expect(err.code).toBe('ERR-SYS-09');
      expect(err.details).toEqual({ availableQty: 8 });
      expect((await errorOf(update({ availableQty: 15 }))).details).toEqual({
        fields: { expectedAvailableQty: 'required' },
      });
      await update({ availableQty: 15, expectedAvailableQty: 8 });
      expect(saved()).toMatchObject({ availableQty: 15 });
    });

    it('TC-9.23: other edits keep the stock as it is now', async () => {
      stored = productRow({ availableQty: 8 });
      await update({ description: 'Mô tả mới' });
      expect(saved()).toMatchObject({ availableQty: 8, description: 'Mô tả mới' });
    });

    it('TC-9.25: renaming changes the link only before the first listing', async () => {
      await update({ name: 'Làn cói' });
      expect(saved()).toMatchObject({ name: 'Làn cói', slug: 'lan-coi' });
      db.product.update.mockClear();
      stored = productRow({ visibility: HIDDEN, everPublished: true });
      await update({ name: 'Làn cói' });
      expect(saved().slug).toBeUndefined();
    });

    it('dropped images are detached, not deleted', async () => {
      await update({ imageAssetIds: ['img-1'] });
      expect(db.asset.updateMany).toHaveBeenCalledWith({
        where: {
          ownerKind: 'PRODUCT',
          ownerId: 'p-1',
          purpose: 'GALLERY',
          id: { notIn: ['img-1'] },
        },
        data: { ownerId: null },
      });
    });
  });

  describe('DELETE', () => {
    it('TC-9.8: deletes a draft and detaches its images', async () => {
      await service.remove(artisan, 'p-1');
      expect(db.asset.updateMany).toHaveBeenCalledWith({
        where: { ownerKind: 'PRODUCT', ownerId: 'p-1' },
        data: { ownerId: null },
      });
      expect(db.product.delete).toHaveBeenCalledWith({ where: { id: 'p-1' } });
    });

    it('TC-9.9: refuses a product that was listed or has a lot', async () => {
      stored = productRow({ visibility: HIDDEN, everPublished: true });
      expect((await errorOf(service.remove(artisan, 'p-1'))).code).toBe('ERR-UC09-04');
      stored = productRow();
      db.lot.count.mockResolvedValue(1);
      expect((await errorOf(service.remove(artisan, 'p-1'))).code).toBe('ERR-UC09-04');
    });
  });

  it('TC-9.24: lists 20 per page, newest first, only this shop', async () => {
    db.product.count.mockResolvedValue(41);
    const page = await service.list(artisan, { page: 2, visibility: HIDDEN });
    expect(db.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 'shop-1', visibility: HIDDEN },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: 20,
        take: 20,
      }),
    );
    expect(page).toMatchObject({ page: 2, limit: 20, total: 41, totalPages: 3 });
  });

  it('an account without a shop gets ERR-UC09-05', async () => {
    db.shop.findUnique.mockResolvedValue(null);
    expect((await errorOf(service.list(artisan, {}))).code).toBe('ERR-UC09-05');
  });
});
