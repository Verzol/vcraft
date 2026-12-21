import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IStorageService } from '../../infrastructure/storage/storage.interface';
import { OrderJournalService } from './order-journal.service';

const buyer = { id: 'buyer', accountType: 'BUYER' } as AuthenticatedUser;
const orderId = 'custom-order';
const denied = {
  status: 403,
  code: 'ERR-UC24-01',
  message: 'Bạn không có quyền xem nhật ký của đơn này.',
};
const failed = {
  status: 500,
  code: 'ERR-UC24-02',
  message: 'Chưa tải được nhật ký sản xuất. Vui lòng thử lại.',
};
const createdAt = new Date('2026-12-11T13:50:00Z');
const first = {
  id: 'step-1',
  stepDate: new Date('2026-12-06Z'),
  title: 'Chuẩn bị',
  body: 'Chọn mây',
  isEdited: false,
};
const last = { ...first, id: 'step-3', stepDate: new Date('2026-12-09Z'), isEdited: true };
const active = {
  id: 'lot-a',
  state: 'IN_PROGRESS',
  category: { name: 'Đan lát', id: 'category-private' },
  name: 'Lô thứ nhất',
  quantity: 12,
  startDate: new Date('2026-12-05Z'),
  steps: [],
  corrections: [],
  qrToken: 'not-for-buyers',
  shopId: 'shop-private',
};
const shipped = {
  ...active,
  id: 'lot-b',
  name: 'Lô thứ hai',
  state: 'SHIPPED',
  steps: [first, { ...first, id: 'step-2' }, last],
  corrections: [{ id: 'correction-id', body: 'Cập nhật màu', createdAt }],
};

function setup() {
  const tx = {
    order: { findFirst: jest.fn().mockResolvedValue({ id: orderId }) },
    lot: { findMany: jest.fn().mockResolvedValue([active, shipped]) },
    asset: {
      findMany: jest.fn().mockResolvedValue([
        { ownerId: 'step-1', objectKey: 'a', thumbnailKey: null, id: 'asset-private' },
        { ownerId: 'step-3', objectKey: 'b', thumbnailKey: 'thumb-b' },
      ]),
    },
  };
  const prisma = { $transaction: jest.fn((read) => read(tx)) };
  const storage = { getPublicUrl: jest.fn((key: string) => 'https://img.example/' + key) };
  const service = new OrderJournalService(
    prisma as unknown as PrismaService,
    storage as unknown as IStorageService,
  );
  return { tx, prisma, storage, service };
}

describe('UC-24 buyer order journal', () => {
  it('reads all lots of the owned custom order without state or shop visibility filters (TC-24.1/4/5)', async () => {
    const { service, tx, prisma } = setup();
    const { lots } = await service.read(buyer, orderId);
    expect(lots.map((lot) => lot.id)).toEqual(['lot-a', 'lot-b']);
    expect(lots[0]).toStrictEqual({
      id: 'lot-a',
      name: 'Lô thứ nhất',
      categoryName: 'Đan lát',
      quantity: 12,
      startDate: '2026-12-05',
      state: 'IN_PROGRESS',
      steps: [],
      corrections: [],
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'RepeatableRead',
    });
    expect(tx.order.findFirst).toHaveBeenCalledWith({
      where: { id: orderId, kind: 'CUSTOM', buyerId: buyer.id },
      select: { id: true },
    });
    expect(tx.lot.findMany.mock.calls[0][0].where).toStrictEqual({ orderId });
    expect(tx.order.findFirst.mock.invocationCallOrder[0]).toBeLessThan(
      tx.lot.findMany.mock.invocationCallOrder[0],
    );
  });

  it('projects dated ordered steps, edited labels, only their ordered gallery photos, and corrections (TC-24.2)', async () => {
    const { service, tx } = setup();
    const { lots } = await service.read(buyer, orderId);
    const common = {
      title: first.title,
      body: first.body,
      stepDate: '2026-12-06',
      isEdited: false,
    };
    expect(lots[1]).toStrictEqual({
      id: 'lot-b',
      name: 'Lô thứ hai',
      categoryName: 'Đan lát',
      quantity: 12,
      startDate: '2026-12-05',
      state: 'SHIPPED',
      steps: [
        { ...common, images: [{ url: 'https://img.example/a', thumbnailUrl: null }] },
        { ...common, images: [] },
        {
          ...common,
          stepDate: '2026-12-09',
          isEdited: true,
          images: [{ url: 'https://img.example/b', thumbnailUrl: 'https://img.example/thumb-b' }],
        },
      ],
      corrections: [{ body: 'Cập nhật màu', createdAt }],
    });
    const query = tx.lot.findMany.mock.calls[0][0];
    expect(query.orderBy).toEqual([{ startDate: 'asc' }, { id: 'asc' }]);
    expect(query.select.steps.orderBy).toEqual([
      { stepDate: 'asc' },
      { createdAt: 'asc' },
      { id: 'asc' },
    ]);
    expect(query.select.corrections.orderBy).toEqual([{ createdAt: 'asc' }, { id: 'asc' }]);
    for (const field of ['qrToken', 'order', 'orderId', 'product', 'shopId', 'shop']) {
      expect(query.select).not.toHaveProperty(field);
    }
    expect(tx.asset.findMany).toHaveBeenCalledTimes(1);
    expect(tx.asset.findMany).toHaveBeenCalledWith({
      where: {
        ownerId: { in: ['step-1', 'step-2', 'step-3'] },
        ownerKind: 'LOT_STEP',
        purpose: 'GALLERY',
        mime: { in: expect.arrayContaining(['image/jpeg']) },
      },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { ownerId: true, objectKey: true, thumbnailKey: true },
    });
  });

  it('returns an empty list for an owned order without lots, without an asset read (TC-24.3)', async () => {
    const { service, tx } = setup();
    tx.lot.findMany.mockResolvedValueOnce([]);
    await expect(service.read(buyer, orderId)).resolves.toStrictEqual({ lots: [] });
    expect(tx.asset.findMany).not.toHaveBeenCalled();
  });

  it.each(['COMPLETED', 'CANCELLED'])(
    'retains journals after order %s (TC-24.5/8)',
    async (state) => {
      const { service, tx } = setup();
      tx.order.findFirst.mockResolvedValueOnce({ id: orderId, state });
      await expect(service.read(buyer, orderId)).resolves.toMatchObject({
        lots: [{ id: 'lot-a' }, { id: 'lot-b' }],
      });
      expect(tx.order.findFirst.mock.calls[0][0].where).not.toHaveProperty('state');
    },
  );

  it.each(['other-owner', 'missing', 'retail'])(
    'gives indistinguishable denial without reading lots: %s (TC-24.6/9)',
    async (id) => {
      const { service, tx } = setup();
      tx.order.findFirst.mockResolvedValueOnce(null);
      await expect(service.read(buyer, id)).rejects.toMatchObject(denied);
      expect(tx.order.findFirst).toHaveBeenCalledWith({
        where: { id, kind: 'CUSTOM', buyerId: buyer.id },
        select: { id: true },
      });
      expect(tx.lot.findMany).not.toHaveBeenCalled();
      expect(tx.asset.findMany).not.toHaveBeenCalled();
    },
  );

  it('allows an artisan who placed the order at another shop (TC-24.11)', async () => {
    const { service, tx } = setup();
    const artisan = {
      ...buyer,
      id: 'ordering-artisan',
      accountType: 'ARTISAN',
      shopId: 'own-shop',
    } as const;
    await expect(service.read(artisan, orderId)).resolves.toMatchObject({
      lots: [{ id: active.id }, { id: shipped.id }],
    });
    expect(tx.order.findFirst).toHaveBeenCalledWith({
      where: { id: orderId, kind: 'CUSTOM', buyerId: artisan.id },
      select: { id: true },
    });
  });

  it.each(['same-shop', 'other-shop'])(
    'denies a non-ordering artisan at %s after checking ownership but before reading the journal (TC-24.9/11)',
    async (shopId) => {
      const { service, tx, storage } = setup();
      const artisan = {
        ...buyer,
        id: 'artisan-' + shopId,
        accountType: 'ARTISAN',
        shopId,
      } as const;
      tx.order.findFirst.mockResolvedValueOnce(null);
      await expect(service.read(artisan, orderId)).rejects.toMatchObject(denied);
      expect(tx.order.findFirst).toHaveBeenCalledWith({
        where: { id: orderId, kind: 'CUSTOM', buyerId: artisan.id },
        select: { id: true },
      });
      expect(tx.lot.findMany).not.toHaveBeenCalled();
      expect(tx.asset.findMany).not.toHaveBeenCalled();
      expect(storage.getPublicUrl).not.toHaveBeenCalled();
    },
  );

  it.each(['ADMIN', 'SUPER_ADMIN'] as const)(
    'denies %s before any read (TC-24.6/9)',
    async (accountType) => {
      const { service, prisma } = setup();
      await expect(
        service.read({ ...buyer, accountType, shopId: null }, orderId),
      ).rejects.toMatchObject(denied);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it.each(['order', 'lots', 'images'] as const)(
    'sanitizes a failed %s read (TC-24.10)',
    async (source) => {
      const { service, tx } = setup();
      const read = { order: tx.order.findFirst, lots: tx.lot.findMany, images: tx.asset.findMany }[
        source
      ];
      read.mockRejectedValueOnce(new Error('private DB detail'));
      await expect(service.read(buyer, orderId)).rejects.toMatchObject(failed);
      if (source === 'order') expect(tx.lot.findMany).not.toHaveBeenCalled();
    },
  );
});
