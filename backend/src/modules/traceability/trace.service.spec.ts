import { Prisma } from '@prisma/client';
import { IS_PUBLIC_KEY } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IStorageService } from '../../infrastructure/storage/storage.interface';
import { TraceController } from './trace.controller';
import { TraceService } from './trace.service';

const qrToken = 'stable-token';
const title = 'Chọn nguyên liệu';
const step = {
  id: 'step',
  title,
  body: 'Chọn sợi mây',
  stepDate: new Date('2026-12-02'),
  isEdited: true,
};
const createdAt = new Date('2026-12-05T18:30:00Z');
const lot = {
  id: 'internal-lot',
  code: 'LO-2026-0001',
  name: 'Lô giỏ',
  quantity: 15,
  startDate: new Date('2026-12-01'),
  reopenedAt: new Date('2026-12-03T18:00:00Z'),
  state: 'SHIPPED',
  listOnProduct: false,
  category: { name: 'Giỏ và làn', id: 'internal-category' },
  shop: { id: 'shop', name: 'Mây tre', slug: 'may-tre', story: 'Nghề đan', ownerId: 'owner' },
  product: { name: 'Giỏ mây', slug: 'gio-may', price: 650000n },
  steps: [step, { ...step, id: 'other', isEdited: false }],
  corrections: [{ id: 'note', body: 'Đính chính', createdAt }],
};
const avatar = { ownerKind: 'SHOP', ownerId: 'shop', objectKey: 'shop.png', thumbnailKey: null };
const photo = {
  ownerKind: 'LOT_STEP',
  ownerId: 'step',
  objectKey: 'step.jpg',
  thumbnailKey: 'step.webp',
  originalFilename: 'private.jpg',
  uploadedById: 'owner',
};

function setup(status = 'ACTIVE', visibility: string | null = 'PUBLISHED') {
  const tx = {
    lot: {
      findUnique: jest.fn().mockResolvedValue({
        shop: { status },
        product: visibility ? { visibility } : null,
        state: lot.state,
      }),
      findUniqueOrThrow: jest.fn().mockResolvedValue(lot),
    },
    asset: { findMany: jest.fn().mockResolvedValue([avatar, photo]) },
  };
  const prisma = { $transaction: jest.fn((fn) => fn(tx)) };
  const service = new TraceService(
    prisma as unknown as PrismaService,
    { getPublicUrl: (key: string) => 'https://cdn.example/' + key } as IStorageService,
  );
  return { tx, service, prisma };
}

describe('UC-17 public trace', () => {
  it('allows a guest and looks up only the fixed token, even after a rename (TC-17.11/15)', async () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, TraceController.prototype.detail)).toBe(true);
    const { service, tx } = setup();
    const controller = new TraceController(service);
    await controller.detail(qrToken);
    tx.lot.findUniqueOrThrow.mockResolvedValueOnce({
      ...lot,
      name: 'Lô mới',
      product: { ...lot.product, name: 'Tên mới' },
    });
    expect((await controller.detail(qrToken)).source.name).toBe('Tên mới');
    expect(tx.lot.findUnique.mock.calls.map(([q]) => q.where)).toEqual([{ qrToken }, { qrToken }]);
    expect(tx.lot.findUniqueOrThrow.mock.calls.map(([q]) => q.where)).toEqual([
      { qrToken },
      { qrToken },
    ]);
  });

  it('emits only public fields, ordered steps, owned photos and dated corrections (TC-17.1/7/12/13)', async () => {
    const { service, tx, prisma } = setup();
    expect(await service.detail(qrToken)).toStrictEqual({
      code: lot.code,
      state: 'SHIPPED',
      quantity: 15,
      startDate: '2026-12-01',
      reopenedAt: lot.reopenedAt,
      source: { kind: 'PRODUCT', name: 'Giỏ mây', slug: 'gio-may' },
      shop: {
        name: 'Mây tre',
        slug: 'may-tre',
        story: 'Nghề đan',
        avatar: { url: 'https://cdn.example/shop.png', thumbnailUrl: null },
      },
      steps: [
        {
          title,
          body: step.body,
          stepDate: '2026-12-02',
          isEdited: true,
          images: [
            { url: 'https://cdn.example/step.jpg', thumbnailUrl: 'https://cdn.example/step.webp' },
          ],
        },
        { title, body: step.body, stepDate: '2026-12-02', isEdited: false, images: [] },
      ],
      corrections: [{ body: 'Đính chính', createdAt }],
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
    expect(tx.lot.findUniqueOrThrow.mock.calls[0][0].select).toMatchObject({
      steps: { orderBy: [{ stepDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] },
      corrections: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
    });
    expect(tx.asset.findMany.mock.calls[0][0]).toMatchObject({
      where: {
        OR: expect.arrayContaining([
          { ownerKind: 'SHOP', purpose: 'AVATAR', ownerId: 'shop' },
          { ownerKind: 'LOT_STEP', purpose: 'GALLERY', ownerId: { in: ['step', 'other'] } },
        ]),
      },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
  });

  it('never selects or serializes orders, samples or buyer data (TC-17.9/17)', async () => {
    const { service, tx } = setup('ACTIVE', null);
    tx.lot.findUniqueOrThrow.mockResolvedValueOnce({
      ...lot,
      product: null,
      orderId: 'order-id',
      order: { code: 'DR-1', buyer: 'secret', price: 500, rfq: { sampleProduct: lot.product } },
    });
    const result = await service.detail(qrToken);
    expect(result.source).toStrictEqual({
      kind: 'CUSTOM_ORDER',
      name: 'Lô giỏ',
      categoryName: 'Giỏ và làn',
    });
    expect(JSON.stringify(result)).not.toMatch(
      /DR-1|secret|order-id|price|500|gio-may|Giỏ mây|private.jpg/,
    );
    for (const query of [tx.lot.findUnique, tx.lot.findUniqueOrThrow]) {
      const { select } = query.mock.calls[0][0];
      expect(select).toBeDefined();
      expect(JSON.stringify(select)).not.toMatch(
        /"order"|"orderId"|buyer|price|rfq|sampleProduct/i,
      );
    }
  });

  it.each(['DRAFT', 'HIDDEN'])(
    'keeps the journal but omits the %s product link (TC-17.8/16)',
    async (visibility) => {
      const { service } = setup('PAUSED', visibility);
      const result = await service.detail(qrToken);
      expect(result.steps).toHaveLength(2);
      expect(result.source).toStrictEqual({ kind: 'PRODUCT', name: 'Giỏ mây', slug: null });
      expect(result.shop.slug).toBe('may-tre');
    },
  );

  it('keeps a published product link when the shop is paused and the lot is unlisted', async () => {
    const { service } = setup('PAUSED');
    expect((await service.detail(qrToken)).source).toMatchObject({ slug: 'gio-may' });
  });

  it('returns an empty in-progress journal without corrections (TC-17.5/6)', async () => {
    const { tx, service } = setup();
    tx.lot.findUnique.mockResolvedValueOnce({
      shop: { status: 'ACTIVE' },
      product: { visibility: 'PUBLISHED' },
      state: 'IN_PROGRESS',
    });
    tx.lot.findUniqueOrThrow.mockResolvedValueOnce({
      ...lot,
      state: 'IN_PROGRESS',
      steps: [],
      reopenedAt: null,
    });
    tx.asset.findMany.mockResolvedValueOnce([]);
    expect(await service.detail(qrToken)).toMatchObject({
      state: 'IN_PROGRESS',
      steps: [],
      corrections: [],
      reopenedAt: null,
      shop: { avatar: null },
    });
  });

  it.each([
    [null, 'ERR-UC17-01'],
    [{ shop: { status: 'PREPARING' } }, 'ERR-UC17-02'],
  ] as const)('stops before reading the log for %j (TC-17.2/3)', async (row, code) => {
    const { tx, service } = setup();
    tx.lot.findUnique.mockResolvedValueOnce(row);
    await expect(service.detail(qrToken)).rejects.toMatchObject({
      code,
      status: 404,
      details: undefined,
    });
    expect(tx.lot.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(tx.asset.findMany).not.toHaveBeenCalled();
  });

  it.each(['', 'a'.repeat(65), 'stable-token\0suffix'])(
    'rejects invalid token %# without querying',
    async (token) => {
      const { service, prisma } = setup();
      await expect(service.detail(token)).rejects.toMatchObject({
        code: 'ERR-UC17-01',
        status: 404,
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('maps read errors without leaking internals (TC-17.4)', async () => {
    const { tx, service } = setup();
    tx.asset.findMany.mockRejectedValueOnce(new Error('private exception'));
    await expect(service.detail(qrToken)).rejects.toMatchObject({
      code: 'ERR-UC17-03',
      status: 500,
      message: 'Trang chưa tải xong. Vui lòng thử lại.',
    });
  });
});
