import {
  AccountType,
  CertificateVerification,
  NotificationArea,
  Prisma,
  ShopStatus,
} from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { ShopChangeRequestDto } from './dto/shop-change-request.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { SellerShopService } from './seller-shop.service';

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

const IMG_1 = '11111111-1111-4111-8111-111111111111';
const IMG_2 = '22222222-2222-4222-8222-222222222222';
const IMG_3 = '33333333-3333-4333-8333-333333333333';

const shopRow = (over: Record<string, unknown> = {}) => ({
  id: 'shop-1',
  ownerId: 'acc-1',
  applicationId: 'app-1',
  name: 'Xưởng mây tre Bình An',
  slug: 'xuong-may-tre-binh-an',
  address: 'Thôn Phú Vinh, Chương Mỹ, Hà Nội',
  startedYear: 1985,
  story: 'Ba đời làm mây tre.',
  publicPhones: ['0912345678'],
  status: ShopStatus.ACTIVE,
  latitude: null,
  longitude: null,
  certificates: [],
  deliveryOptions: [],
  shopChanges: [],
  ...over,
});

const image = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  ownerKind: 'SHOP',
  ownerId: null,
  uploadedById: 'acc-1',
  mime: 'image/jpeg',
  purpose: 'GALLERY',
  position: 0,
  ...over,
});

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(BusinessException);
  await promise.catch((err: BusinessException) => expect(err.code).toBe(code));
}

describe('SellerShopService (UC-07)', () => {
  let service: SellerShopService;
  type Table = Record<string, jest.Mock>;
  let db: {
    shop: Table;
    shopChange: Table;
    certificate: Table;
    deliveryOption: Table;
    product: Table;
    asset: Table;
    account: Table;
    $queryRaw: jest.Mock;
    $transaction: jest.Mock;
  };
  let outbox: { emit: jest.Mock };
  let uploads: ReturnType<typeof image>[];

  beforeEach(() => {
    uploads = [];
    db = {
      shop: {
        findUnique: jest.fn().mockResolvedValue(shopRow()),
        findUniqueOrThrow: jest.fn().mockResolvedValue(shopRow()),
        update: jest.fn(),
      },
      shopChange: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'change-1' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      certificate: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'cert-new' }),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      deliveryOption: {
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn(),
      },
      product: { count: jest.fn().mockResolvedValue(0) },
      asset: {
        findMany: jest
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve(where.id?.in ? uploads.filter((u) => where.id.in.includes(u.id)) : []),
          ),
        updateMany: jest.fn(),
        update: jest.fn(),
      },
      account: {
        findMany: jest.fn().mockResolvedValue([{ id: 'super-1' }, { id: 'mod-1' }]),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(),
    };
    db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
    outbox = { emit: jest.fn() };
    const assets = { toView: jest.fn((a) => ({ id: a.id })) };
    service = new SellerShopService(
      db as unknown as PrismaService,
      outbox as unknown as OutboxService,
      assets as unknown as AssetsService,
    );
  });

  describe('GET /seller/shop', () => {
    it('lists all three delivery methods, disabled when the shop has no rows yet', async () => {
      const view = await service.get(artisan);
      expect(view.deliveryOptions).toEqual([
        { method: 'PICKUP', enabled: false, fee: 0 },
        { method: 'SHOP_DELIVERY', enabled: false, fee: 0 },
        { method: 'GHN', enabled: false, fee: 0 },
      ]);
      expect(view.pendingChange).toBeNull();
    });

    it('TC-7.7: an account without a shop gets ERR-UC07-05', async () => {
      db.shop.findUnique.mockResolvedValue(null);
      await expectCode(service.get(artisan), 'ERR-UC07-05');
    });
  });

  describe('PATCH /seller/shop', () => {
    it('TC-7.1: saves the story and delivery options', async () => {
      await service.update(artisan, {
        story: '  Câu chuyện mới  ',
        deliveryOptions: [
          { method: 'PICKUP', enabled: true },
          { method: 'SHOP_DELIVERY', enabled: true, fee: 30000 },
        ],
      });
      expect(db.shop.update).toHaveBeenCalledWith({
        where: { id: 'shop-1' },
        data: { story: 'Câu chuyện mới' },
      });
      expect(db.deliveryOption.upsert).toHaveBeenCalledTimes(2);
      expect(db.deliveryOption.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { shopId_method: { shopId: 'shop-1', method: 'SHOP_DELIVERY' } },
          create: { shopId: 'shop-1', method: 'SHOP_DELIVERY', enabled: true, fee: BigInt(30000) },
        }),
      );
    });

    it('TC-7.8: a paused shop can still be edited (BR-4)', async () => {
      db.shop.findUnique.mockResolvedValue(shopRow({ status: ShopStatus.PAUSED }));
      await service.update(artisan, { story: 'Đang tạm nghỉ' });
      expect(db.shop.update).toHaveBeenCalled();
    });

    it('TC-7.14: four phones or a duplicate are refused with ERR-UC07-01', async () => {
      const tooMany = service.update(artisan, {
        publicPhones: ['0912345671', '0912345672', '0912345673', '0912345674'],
      });
      await expectCode(tooMany, 'ERR-UC07-01');

      const duplicate = service.update(artisan, { publicPhones: ['0912345678', '0912345678'] });
      await duplicate.catch((err: BusinessException) =>
        expect(err.details).toEqual({ fields: { 'publicPhones.1': 'duplicate' } }),
      );
      expect(db.shop.update).not.toHaveBeenCalled();
    });

    it('reports every invalid field at once (Alt-01)', async () => {
      const promise = service.update(artisan, {
        story: 'x'.repeat(2001),
        startedYear: 1800,
        publicPhones: ['123'],
        deliveryOptions: [{ method: 'SHOP_DELIVERY', enabled: true, fee: 2_000_000 }],
      });
      await expectCode(promise, 'ERR-UC07-01');
      await promise.catch((err: BusinessException) =>
        expect(err.details).toEqual({
          fields: {
            story: 'tooLong',
            startedYear: 'invalid',
            'publicPhones.0': 'invalid',
            'deliveryOptions.SHOP_DELIVERY.fee': 'invalid',
          },
        }),
      );
    });

    // @IsOptional() lets null past the DTO, so the service must refuse it (not crash with 500).
    it.each([
      ['publicPhones', { publicPhones: null }],
      ['photoAssetIds', { photoAssetIds: null }],
      ['certificates', { certificates: null }],
      ['deliveryOptions', { deliveryOptions: null }],
      [
        'deliveryOptions.SHOP_DELIVERY.fee',
        { deliveryOptions: [{ method: 'SHOP_DELIVERY', enabled: true, fee: null }] },
      ],
    ])('refuses null %s with ERR-UC07-01', async (field, body) => {
      const promise = service.update(artisan, body as unknown as UpdateShopDto);
      await expectCode(promise, 'ERR-UC07-01');
      await promise.catch((err: BusinessException) =>
        expect(err.details).toEqual({ fields: { [field]: 'invalid' } }),
      );
      expect(db.shop.update).not.toHaveBeenCalled();
      expect(db.deliveryOption.upsert).not.toHaveBeenCalled();
    });

    it('requires a fee when shop delivery is switched on', async () => {
      await expectCode(
        service.update(artisan, {
          deliveryOptions: [{ method: 'SHOP_DELIVERY', enabled: true }],
        }),
        'ERR-UC07-01',
      );
    });

    describe('BR-6: at least one delivery method while ready products are listed', () => {
      it('TC-7.6: switching everything off is refused with ERR-UC07-04', async () => {
        db.product.count.mockResolvedValue(2);
        await expectCode(
          service.update(artisan, {
            deliveryOptions: [
              { method: 'PICKUP', enabled: false },
              { method: 'SHOP_DELIVERY', enabled: false },
              { method: 'GHN', enabled: false },
            ],
          }),
          'ERR-UC07-04',
        );
        expect(db.deliveryOption.upsert).not.toHaveBeenCalled();
      });

      it('GHN alone does not count because checkout cannot sell with it yet', async () => {
        db.product.count.mockResolvedValue(1);
        await expectCode(
          service.update(artisan, {
            deliveryOptions: [
              { method: 'PICKUP', enabled: false },
              { method: 'SHOP_DELIVERY', enabled: false },
              { method: 'GHN', enabled: true },
            ],
          }),
          'ERR-UC07-04',
        );
      });

      it('counts stored methods that the request leaves out', async () => {
        db.product.count.mockResolvedValue(1);
        db.deliveryOption.findMany.mockResolvedValue([
          { method: 'PICKUP', enabled: true, fee: BigInt(0) },
        ]);
        await service.update(artisan, {
          deliveryOptions: [{ method: 'SHOP_DELIVERY', enabled: false }],
        });
        expect(db.deliveryOption.upsert).toHaveBeenCalledTimes(1);
      });

      it('allows everything off when no ready product is listed', async () => {
        await service.update(artisan, {
          deliveryOptions: [{ method: 'PICKUP', enabled: false }],
        });
        expect(db.deliveryOption.upsert).toHaveBeenCalled();
      });
    });

    describe('images (Alt-02, BR-7)', () => {
      it('attaches the avatar and photos uploaded by the artisan', async () => {
        uploads = [image(IMG_1), image(IMG_2)];
        await service.update(artisan, { avatarAssetId: IMG_1, photoAssetIds: [IMG_2] });
        expect(db.asset.update).toHaveBeenCalledWith({
          where: { id: IMG_1 },
          data: { ownerId: 'shop-1', purpose: 'AVATAR', position: 0 },
        });
        expect(db.asset.update).toHaveBeenCalledWith({
          where: { id: IMG_2 },
          data: { ownerId: 'shop-1', purpose: 'GALLERY', position: 0 },
        });
      });

      it("refuses another user's upload with ERR-UC07-02", async () => {
        uploads = [image(IMG_1, { uploadedById: 'someone-else' })];
        await expectCode(service.update(artisan, { photoAssetIds: [IMG_1] }), 'ERR-UC07-02');
      });

      it('refuses a PDF with ERR-UC07-02', async () => {
        uploads = [image(IMG_1, { mime: 'application/pdf' })];
        await expectCode(service.update(artisan, { avatarAssetId: IMG_1 }), 'ERR-UC07-02');
      });

      it('refuses more than 10 photos with ERR-UC07-02', async () => {
        const ids = Array.from(
          { length: 11 },
          (_, i) => `00000000-0000-4000-8000-0000000000${10 + i}`,
        );
        await expectCode(service.update(artisan, { photoAssetIds: ids }), 'ERR-UC07-02');
      });

      it('keeps photos copied from the application (already owned by the shop)', async () => {
        uploads = [image(IMG_1, { ownerId: 'shop-1', uploadedById: 'acc-1' })];
        await service.update(artisan, { photoAssetIds: [IMG_1] });
        expect(db.asset.update).toHaveBeenCalled();
      });
    });

    describe('certificates (BR-5, BR-9)', () => {
      const verified = {
        id: 'cert-1',
        shopId: 'shop-1',
        title: 'OCOP 3 sao',
        verification: CertificateVerification.VERIFIED,
        version: 2,
      };

      beforeEach(() => {
        db.certificate.findMany.mockResolvedValue([verified]);
        db.asset.findMany.mockImplementation(({ where }) => {
          if (where.id?.in)
            return Promise.resolve(uploads.filter((u) => where.id.in.includes(u.id)));
          if (where.ownerKind === 'CERTIFICATE')
            return Promise.resolve([{ id: IMG_1, ownerId: 'cert-1' }]);
          return Promise.resolve([]);
        });
      });

      it('TC-7.12: replacing an image resets the label and bumps the version', async () => {
        uploads = [image(IMG_2, { ownerKind: 'CERTIFICATE' })];
        await service.update(artisan, {
          certificates: [{ id: 'cert-1', title: 'OCOP 3 sao', assetIds: [IMG_2] }],
        });
        expect(db.certificate.update).toHaveBeenCalledWith({
          where: { id: 'cert-1' },
          data: expect.objectContaining({
            verification: CertificateVerification.SELF_PROVIDED,
            verifiedBy: null,
            version: { increment: 1 },
          }),
        });
      });

      it('renaming resets the label too', async () => {
        uploads = [image(IMG_1, { ownerKind: 'CERTIFICATE', ownerId: 'cert-1' })];
        await service.update(artisan, {
          certificates: [{ id: 'cert-1', title: 'OCOP 4 sao', assetIds: [IMG_1] }],
        });
        expect(db.certificate.update).toHaveBeenCalled();
      });

      it('keeps the verified label when nothing changed', async () => {
        uploads = [image(IMG_1, { ownerKind: 'CERTIFICATE', ownerId: 'cert-1' })];
        await service.update(artisan, {
          certificates: [{ id: 'cert-1', title: 'OCOP 3 sao', assetIds: [IMG_1] }],
        });
        expect(db.certificate.update).not.toHaveBeenCalled();
      });

      it('creates new certificates and deletes the ones left out', async () => {
        uploads = [image(IMG_3, { ownerKind: 'CERTIFICATE' })];
        await service.update(artisan, {
          certificates: [{ title: 'Làng nghề truyền thống', assetIds: [IMG_3] }],
        });
        expect(db.certificate.deleteMany).toHaveBeenCalledWith({
          where: { id: { in: ['cert-1'] } },
        });
        expect(db.certificate.create).toHaveBeenCalledWith({
          data: { shopId: 'shop-1', title: 'Làng nghề truyền thống' },
          select: { id: true },
        });
        expect(db.asset.update).toHaveBeenCalledWith({
          where: { id: IMG_3 },
          data: { ownerId: 'cert-new', purpose: 'GALLERY', position: 0 },
        });
      });

      it('refuses a certificate without a title or image with ERR-UC07-01', async () => {
        await expectCode(
          service.update(artisan, { certificates: [{ title: ' ', assetIds: [] }] }),
          'ERR-UC07-01',
        );
      });

      it('refuses more than 3 images on one certificate with ERR-UC07-02', async () => {
        await expectCode(
          service.update(artisan, {
            certificates: [{ title: 'OCOP', assetIds: [IMG_1, IMG_2, IMG_3, verified.id] }],
          }),
          'ERR-UC07-02',
        );
      });
    });
  });

  describe('POST /seller/shop/change-requests', () => {
    it('TC-7.4: stores the request, keeps the public name and notifies moderators', async () => {
      await service.requestChange(artisan, { proposedName: 'Xưởng mây tre Phú Vinh' });

      expect(db.shopChange.create).toHaveBeenCalledWith({
        data: {
          shopId: 'shop-1',
          proposedName: 'Xưởng mây tre Phú Vinh',
          proposedAddress: null,
          proposedLatitude: null,
          proposedLongitude: null,
        },
        select: { id: true },
      });
      expect(db.shop.update).not.toHaveBeenCalled();
      expect(outbox.emit).toHaveBeenCalledWith(db, {
        kind: 'SHOP_CHANGE_REQUESTED',
        subjectType: 'SHOP',
        subjectId: 'change-1',
        operationKey: 'shop-change:change-1:requested',
        actorId: 'acc-1',
        beforeState: null,
        afterState: 'PENDING',
        recipients: ['super-1', 'mod-1'].map((userId) => ({
          userId,
          area: NotificationArea.ADMIN,
          template: 'NT-UC07-01',
          title: 'Xưởng xin đổi thông tin',
          body: 'Xưởng Xưởng mây tre Bình An xin đổi tên hoặc địa chỉ và đang chờ duyệt.',
        })),
      });
    });

    it('stores an address change together with the proposed pin (UC-25 Alt-11)', async () => {
      await service.requestChange(artisan, {
        proposedAddress: 'Xóm Mới, Phú Vinh',
        proposedLatitude: 20.9015,
        proposedLongitude: 105.7012,
      });
      expect(db.shopChange.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          proposedAddress: 'Xóm Mới, Phú Vinh',
          proposedLatitude: new Prisma.Decimal('20.901500'),
          proposedLongitude: new Prisma.Decimal('105.701200'),
        }),
        select: { id: true },
      });
    });

    it('refuses an address change without a pin', async () => {
      await expectCode(
        service.requestChange(artisan, { proposedAddress: 'Xóm Mới, Phú Vinh' }),
        'ERR-UC07-01',
      );
      expect(db.shopChange.create).not.toHaveBeenCalled();
    });

    it('refuses an address change with a null pin', async () => {
      const promise = service.requestChange(artisan, {
        proposedAddress: 'Xóm Mới, Phú Vinh',
        proposedLatitude: null,
        proposedLongitude: null,
      } as unknown as ShopChangeRequestDto);
      await expectCode(promise, 'ERR-UC07-01');
      await promise.catch((err: BusinessException) =>
        expect(err.details).toEqual({
          fields: { proposedLatitude: 'invalid', proposedLongitude: 'invalid' },
        }),
      );
      expect(db.shopChange.create).not.toHaveBeenCalled();
    });

    it('TC-7.2: an empty name is refused with ERR-UC07-01', async () => {
      await expectCode(service.requestChange(artisan, { proposedName: '   ' }), 'ERR-UC07-01');
    });

    it('refuses a request that changes nothing', async () => {
      await expectCode(
        service.requestChange(artisan, { proposedName: 'Xưởng mây tre Bình An' }),
        'ERR-UC07-01',
      );
    });

    it('TC-7.5: a second request while one is pending gets ERR-UC07-03', async () => {
      db.shopChange.findFirst.mockResolvedValue({ id: 'change-0' });
      await expectCode(
        service.requestChange(artisan, {
          proposedAddress: 'Xóm Mới, Phú Vinh',
          proposedLatitude: 20.9,
          proposedLongitude: 105.7,
        }),
        'ERR-UC07-03',
      );
      expect(db.shopChange.create).not.toHaveBeenCalled();
      expect(outbox.emit).not.toHaveBeenCalled();
    });

    it('a concurrent request losing the unique index also gets ERR-UC07-03', async () => {
      db.shopChange.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
      );
      await expectCode(service.requestChange(artisan, { proposedName: 'Tên mới' }), 'ERR-UC07-03');
      expect(outbox.emit).not.toHaveBeenCalled();
    });
  });

  describe('Alt-08: rejected name or address change', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const rejectedRow = (over: Record<string, unknown> = {}) => ({
      id: 'change-9',
      status: 'REJECTED',
      proposedName: 'Tên mới',
      proposedAddress: null,
      proposedLatitude: null,
      proposedLongitude: null,
      reason: 'Tên chưa khớp giấy đăng ký hộ kinh doanh.',
      decidedAt: new Date(Date.now() - 2 * DAY),
      acknowledgedAt: null,
      ...over,
    });

    it('returns the latest rejection with its full reason', async () => {
      db.shopChange.findFirst.mockResolvedValue(rejectedRow());
      const view = await service.get(artisan);
      expect(view.lastRejectedChange).toMatchObject({
        id: 'change-9',
        proposedName: 'Tên mới',
        reason: 'Tên chưa khớp giấy đăng ký hộ kinh doanh.',
      });
    });

    it('hides it once acknowledged', async () => {
      db.shopChange.findFirst.mockResolvedValue(rejectedRow({ acknowledgedAt: new Date() }));
      expect((await service.get(artisan)).lastRejectedChange).toBeNull();
    });

    it('hides it after 14 days', async () => {
      db.shopChange.findFirst.mockResolvedValue(
        rejectedRow({ decidedAt: new Date(Date.now() - 15 * DAY) }),
      );
      expect((await service.get(artisan)).lastRejectedChange).toBeNull();
    });

    it('hides it when the latest decision is an approval', async () => {
      db.shopChange.findFirst.mockResolvedValue(rejectedRow({ status: 'APPROVED', reason: null }));
      expect((await service.get(artisan)).lastRejectedChange).toBeNull();
    });

    it('hides it while a new request is pending', async () => {
      db.shop.findUniqueOrThrow.mockResolvedValue(shopRow({ shopChanges: [{ id: 'change-10' }] }));
      db.shopChange.findFirst.mockResolvedValue(rejectedRow());
      expect((await service.get(artisan)).lastRejectedChange).toBeNull();
    });

    it("acknowledges only the caller's own rejected request", async () => {
      await service.acknowledgeChange(artisan, 'change-9');
      expect(db.shopChange.updateMany).toHaveBeenCalledWith({
        where: { id: 'change-9', shopId: 'shop-1', status: 'REJECTED', acknowledgedAt: null },
        data: { acknowledgedAt: expect.any(Date) },
      });
    });

    it('acknowledging twice is harmless', async () => {
      db.shopChange.updateMany.mockResolvedValue({ count: 0 });
      db.shopChange.findFirst.mockResolvedValueOnce({ id: 'change-9' });
      await expect(service.acknowledgeChange(artisan, 'change-9')).resolves.toBeDefined();
    });

    it("another shop's request gets ERR-UC07-05", async () => {
      db.shopChange.updateMany.mockResolvedValue({ count: 0 });
      await expectCode(service.acknowledgeChange(artisan, 'change-x'), 'ERR-UC07-05');
    });
  });
});
