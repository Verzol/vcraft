import type { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import type { OutboxService } from '../../infrastructure/outbox/outbox.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { AssetsService } from '../assets/assets.service';
import { RfqService } from './rfq.service';
import { RfqEvents } from './rfq-events';

const buyer = { id: 'buyer', accountType: 'BUYER' } as AuthenticatedUser;
const admin = { id: 'admin', accountType: 'ADMIN' } as AuthenticatedUser;
const shop = { id: '79f4d424-21a0-43b4-a36e-97f5a487902b', name: 'Mây', ownerId: 'owner' };
const categoryId = 'ff46f023-7aa2-41d6-98f2-2fabe965c9b9';
const productId = '3e885261-a9f2-45ce-ba4c-02340c6e872a';
const sampleId = 'c08fc547-b31d-4651-9756-db52607de6b5';
const now = new Date('2026-11-18T09:00:00Z');
const direct = {
  status: 'SENT',
  source: 'DIRECT_SHOP',
  targetShopId: shop.id,
  quantity: 500,
  unit: 'chiếc',
  specifications: 'Giỏ',
  deliveryMethod: 'PICKUP',
} as const;
const broadcast = {
  ...direct,
  source: 'BROADCAST_CATEGORY',
  categoryId,
  deadline: '2026-11-21',
} as const;
const original = {
  ...direct,
  id: 'rfq',
  code: 'YC-2026-0001',
  buyerId: buyer.id,
  firstSentAt: now,
  extensionCount: 0,
  deadline: new Date('2026-11-21T16:59:59.999Z'),
};

function setup(overrides: Record<string, unknown> = {}) {
  const row = { ...original, ...overrides };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ sequence: 1 }]),
    category: {
      findFirst: jest.fn().mockResolvedValue({ id: categoryId }),
      count: jest.fn().mockResolvedValue(1),
    },
    product: {
      findUnique: jest.fn().mockResolvedValue({
        id: productId,
        shopId: shop.id,
        visibility: 'PUBLISHED',
        name: 'Giỏ tre',
        availableQty: 0,
      }),
    },
    shop: { findMany: jest.fn().mockResolvedValue([shop]), count: jest.fn().mockResolvedValue(1) },
    rfq: {
      findFirst: jest.fn().mockResolvedValue(row),
      create: jest.fn().mockImplementation(({ data }) => ({ id: 'new', status: 'DRAFT', ...data })),
      update: jest.fn().mockImplementation(({ data }) => ({ ...row, ...data })),
      delete: jest.fn(),
    },
    invitation: {
      createMany: jest.fn(),
      findFirst: jest.fn().mockResolvedValue({ id: 'inv', shop }),
      update: jest.fn(),
      findMany: jest.fn().mockResolvedValue([{ shop }]),
      updateMany: jest.fn(),
    },
    quote: { count: jest.fn().mockResolvedValue(1), updateMany: jest.fn() },
    order: { findFirst: jest.fn() },
    rfqEvent: { create: jest.fn() },
    asset: {
      findFirst: jest.fn().mockResolvedValue({ id: 'photo' }),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const lockRowsByIds = jest.fn();
  const db = { $transaction: jest.fn((work) => work(tx)), lockRowsByIds };
  const outbox = { emit: jest.fn() };
  const assets = {
    toView: jest.fn().mockReturnValue({ thumbnailUrl: '/photo' }),
    copyToOwner: jest.fn(),
  };
  const service = new RfqService(
    db as unknown as PrismaService,
    assets as unknown as AssetsService,
    new RfqEvents(outbox as unknown as OutboxService),
  );
  return { service, tx, row, lockRowsByIds, assets, outbox };
}

beforeEach(() => {
  jest.useFakeTimers({ now });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('UC-18 routing, draft lifecycle and sending', () => {
  it('sends a sold-out published sample only to its current active shop and freezes the preview', async () => {
    const { service, tx, outbox } = setup();
    const result = await service.save(buyer, {
      ...direct,
      source: 'FROM_PRODUCT',
      sampleProductId: productId,
      sampleAssetIds: [sampleId],
    });
    expect(result).toEqual({ id: 'new', status: 'SENT', code: 'YC-2026-0002' });
    expect(tx.shop.findMany.mock.calls[0][0].where).toMatchObject({
      id: shop.id,
      status: 'ACTIVE',
      acceptsRequests: true,
      ownerId: { not: buyer.id },
    });
    expect(tx.rfq.create.mock.calls[0][0].data).toMatchObject({
      targetShopId: shop.id,
      firstSentAt: now,
      deadline: original.deadline,
      sampleProductSnapshot: { productId, name: 'Giỏ tre', thumbnailUrl: '/photo' },
    });
    expect(tx.invitation.createMany).toHaveBeenCalledWith({
      data: [{ rfqId: 'new', shopId: shop.id }],
    });
    expect(tx.asset.updateMany.mock.calls[1][0].where).toMatchObject({
      ownerKind: 'RFQ',
      purpose: 'SAMPLE',
      uploadedById: buyer.id,
      id: sampleId,
      OR: [{ ownerId: null }, { ownerId: 'new' }],
    });
    expect(outbox.emit).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        actorId: buyer.id,
        recipients: [
          expect.objectContaining({
            template: 'NT-UC18-01',
            userId: 'owner',
            body: expect.stringContaining('Từ sản phẩm Giỏ tre'),
          }),
        ],
      }),
    );
  });
  it('sends home delivery with canonical units and an editable phone without including contact in the notice', async () => {
    const { service, tx, outbox } = setup();
    const phone = '0987654321';
    const addressDetail = 'Số 12, ngõ 4';
    const values = { provinceCode: '01', wardCode: '00004', phone, addressDetail };
    await expect(
      service.save(
        { ...buyer, fullName: 'Tên người nhận' },
        {
          ...direct,
          deliveryMethod: 'SHOP_DELIVERY',
          recipientSnapshot: {
            ...values,
            fullName: 'forged',
            provinceName: 'forged',
            wardName: 'forged',
          },
        },
      ),
    ).resolves.toMatchObject({ status: 'SENT' });
    expect(tx.rfq.create.mock.calls[0][0].data.recipientSnapshot).toEqual({
      ...values,
      fullName: 'Tên người nhận',
      provinceName: 'Thành phố Hà Nội',
      wardName: 'Phường Ba Đình',
    });
    expect(tx.invitation.createMany).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(outbox.emit.mock.calls[0][1])).not.toMatch(
      /Tên người nhận|0987654321|Số 12/,
    );
  });
  it('rejects an upload not claimed by the conditional update before creating any invitations', async () => {
    const { service, tx, outbox } = setup();
    tx.asset.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.save(buyer, { ...direct, sampleAssetIds: [sampleId] }),
    ).rejects.toMatchObject({ code: 'ERR-UC18-02' });
    expect(tx.invitation.createMany).not.toHaveBeenCalled();
    expect(outbox.emit).not.toHaveBeenCalled();
  });
  it('saves a partial private draft, sends it from stored fields only once, and records the transition', async () => {
    const { service, tx, outbox, lockRowsByIds } = setup({ status: 'DRAFT', firstSentAt: null });
    await expect(
      service.save(buyer, { status: 'DRAFT', source: 'DIRECT_SHOP', targetShopId: shop.id }),
    ).resolves.toMatchObject({ status: 'DRAFT' });
    expect(tx.invitation.createMany).not.toHaveBeenCalled();
    expect(outbox.emit).not.toHaveBeenCalled();
    await service.save(buyer, { status: 'SENT' }, 'rfq');
    expect(lockRowsByIds).toHaveBeenCalledWith(tx, 'rfqs', ['rfq']);
    expect(tx.rfq.update.mock.calls[0][0].data).toMatchObject({
      firstSentAt: now,
      status: 'SENT',
      specifications: 'Giỏ',
    });
    expect(tx.rfqEvent.create.mock.calls[1][0].data).toMatchObject({
      fromState: 'DRAFT',
      toState: 'SENT',
      actorId: buyer.id,
    });
    expect(outbox.emit).toHaveBeenCalledTimes(1);
  });
  it('deletes only an owned draft and detaches its assets', async () => {
    const { service, tx } = setup({ status: 'DRAFT' });
    await service.remove(buyer, 'rfq');
    expect(tx.asset.updateMany).toHaveBeenCalledWith({
      where: { ownerKind: 'RFQ', ownerId: 'rfq', uploadedById: 'buyer' },
      data: { ownerId: null },
    });
    expect(tx.rfq.delete).toHaveBeenCalledWith({ where: { id: 'rfq' } });
  });
  it('does not modify or delete sent content; refuses admins and other buyers', async () => {
    const { service, tx } = setup();
    await expect(service.save(admin, direct)).rejects.toMatchObject({ code: 'ERR-UC18-07' });
    await expect(service.save(buyer, direct, 'rfq')).rejects.toMatchObject({ code: 'ERR-UC18-07' });
    await expect(service.remove(buyer, 'rfq')).rejects.toMatchObject({ code: 'ERR-UC18-07' });
    tx.rfq.findFirst.mockResolvedValue(null);
    await expect(service.save(buyer, direct, 'other')).rejects.toMatchObject({
      code: 'ERR-UC18-07',
    });
    expect(tx.rfq.update).not.toHaveBeenCalled();
    expect(tx.rfq.delete).not.toHaveBeenCalled();
  });
  it('requires separate consent for eligible shops outside a category and never leaks owner IDs', async () => {
    const { service, tx } = setup();
    tx.shop.findMany.mockResolvedValueOnce([]);
    await expect(service.eligible(buyer, { categoryId })).resolves.toMatchObject({
      fallbackRequired: true,
      shops: [{ id: shop.id, name: 'Mây' }],
    });
    expect(tx.shop.findMany.mock.calls[0][0].where.products.some).toEqual({
      visibility: 'PUBLISHED',
      categoryId,
    });
    tx.shop.findMany.mockResolvedValueOnce([]);
    await expect(service.save(buyer, broadcast)).rejects.toMatchObject({
      code: 'ERR-UC18-01',
      details: { errors: [expect.stringContaining('confirmBroadcast')] },
    });
    expect(tx.rfq.create).not.toHaveBeenCalled();
    tx.shop.findMany.mockResolvedValueOnce([]);
    await expect(
      service.save(buyer, { ...broadcast, confirmBroadcast: true }),
    ).resolves.toMatchObject({ status: 'SENT' });
  });
  it('rejects a changed private target, but preserves a broadcast draft when every shop disappears', async () => {
    const { service, tx, outbox } = setup();
    tx.shop.findMany.mockResolvedValue([]);
    await expect(service.save(buyer, direct)).rejects.toMatchObject({ code: 'ERR-UC18-04' });
    await expect(service.save(buyer, broadcast)).rejects.toMatchObject({
      code: 'ERR-UC18-05',
      details: { draftId: 'new' },
    });
    expect(tx.rfq.create.mock.calls[0][0].data).toMatchObject({
      status: 'DRAFT',
      firstSentAt: null,
      categoryId,
    });
    expect(outbox.emit).not.toHaveBeenCalled();
  });
  it('extends a private unanswered timeout once, resetting only the reminder', async () => {
    const { service, tx, outbox } = setup({ status: 'EXPIRED', expiredReason: 'RESPONSE_TIMEOUT' });
    await service.extend(buyer, 'rfq', '2026-11-28');
    expect(tx.rfq.update.mock.calls[0][0].data).toEqual({
      status: 'SENT',
      expiredReason: null,
      extensionCount: 1,
      deadline: new Date('2026-11-28T16:59:59.999Z'),
    });
    expect(tx.invitation.update.mock.calls[0][0].data).toEqual({ remindedAt: null });
    expect(outbox.emit.mock.calls[0][1].recipients[0].template).toBe('NT-UC18-05');
  });
  it.each([
    { extensionCount: 1 },
    { expiredReason: 'SHOP_DECLINED' },
    { source: 'BROADCAST_CATEGORY' },
    { status: 'ACCEPTED' },
  ])('refuses extension for %j', async (change) => {
    const { service, tx } = setup({
      status: 'EXPIRED',
      expiredReason: 'RESPONSE_TIMEOUT',
      ...change,
    });
    await expect(service.extend(buyer, 'rfq', '2026-11-28')).rejects.toMatchObject({
      code: 'ERR-UC18-06',
    });
    expect(tx.rfq.update).not.toHaveBeenCalled();
  });
  it('copies samples to a fresh draft from an accepted RFQ only after its order was cancelled', async () => {
    const { service, tx, assets } = setup({ status: 'ACCEPTED' });
    await expect(service.clone(buyer, 'rfq')).rejects.toMatchObject({ code: 'ERR-UC18-07' });
    tx.order.findFirst.mockResolvedValue({ id: 'cancelled-order' });
    tx.asset.findMany.mockResolvedValue([{ id: sampleId, position: 0 }]);
    await expect(service.clone(buyer, 'rfq')).resolves.toMatchObject({
      id: 'new',
      status: 'DRAFT',
    });
    expect(assets.copyToOwner).toHaveBeenCalledWith(
      { id: sampleId, position: 0 },
      { ownerKind: 'RFQ', purpose: 'SAMPLE', ownerId: 'new', position: 0 },
      tx,
    );
    expect(tx.rfq.update).not.toHaveBeenCalled();
    expect(tx.rfq.create.mock.calls[0][0].data).not.toHaveProperty('deadline');
  });
});

describe('UC-23 cancellation under the acceptance lock', () => {
  it('notifies only quoting shops and closes prices and pending updates even after the RFQ deadline', async () => {
    const { service, tx, outbox, lockRowsByIds } = setup({
      status: 'RECEIVING_QUOTES',
      deadline: new Date(now.getTime() - 1000),
    });
    await expect(service.cancel(buyer, 'rfq', '  đổi mẫu  ')).resolves.toMatchObject({
      status: 'CANCELLED',
    });
    expect(lockRowsByIds).toHaveBeenCalledWith(tx, 'rfqs', ['rfq']);
    expect(tx.invitation.findMany.mock.calls[0][0].where).toEqual({
      rfqId: 'rfq',
      status: 'QUOTED',
    });
    expect(tx.invitation.updateMany.mock.calls[0][0].where).toEqual({
      rfqId: 'rfq',
      updateRequestStatus: 'PENDING',
    });
    expect(tx.quote.updateMany.mock.calls[0][0].data).toEqual({ status: 'CLOSED' });
    expect(tx.rfqEvent.create.mock.calls[0][0].data).toMatchObject({
      actorId: buyer.id,
      reason: 'đổi mẫu',
    });
    expect(outbox.emit.mock.calls[0][1].recipients).toEqual([
      expect.objectContaining({ template: 'NT-UC23-01', userId: 'owner' }),
    ]);
  });
  it('sends nothing when no shop has quoted', async () => {
    const { service, tx, outbox } = setup();
    tx.invitation.findMany.mockResolvedValue([]);
    await service.cancel(buyer, 'rfq');
    expect(outbox.emit).not.toHaveBeenCalled();
  });
  it.each([
    ['ACCEPTED', '01'],
    ['EXPIRED', '02'],
    ['CANCELLED', '02'],
    ['DRAFT', '02'],
  ])('blocks cancellation of %s', async (status, suffix) => {
    const { service, tx } = setup({ status });
    await expect(service.cancel(buyer, 'rfq')).rejects.toMatchObject({
      code: 'ERR-UC23-' + suffix,
    });
    expect(tx.rfq.update).not.toHaveBeenCalled();
  });
  it('does not reveal a conflicting state to someone who does not own the request', async () => {
    const { service, tx } = setup();
    tx.rfq.findFirst.mockResolvedValue(null);
    await expect(service.cancel(buyer, 'rfq')).rejects.toMatchObject({ code: 'ERR-UC23-03' });
    expect(tx.rfq.update).not.toHaveBeenCalled();
  });
});
