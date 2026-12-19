import { Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AdminShopChangesService } from './admin-shop-changes.service';

const admin = { id: 'mod-1', accountType: 'ADMIN' } as unknown as AuthenticatedUser;
const otherAdmin = { id: 'mod-2', accountType: 'ADMIN' } as unknown as AuthenticatedUser;

/** One shop and one pending change in memory. */
function setup(proposed: Record<string, unknown>) {
  const shop = {
    id: 's1',
    name: 'Xưởng Mây Cũ',
    slug: 'xuong-may-cu',
    address: 'Xóm Bãi, Phú Vinh',
    latitude: new Prisma.Decimal(20.9164),
    longitude: new Prisma.Decimal(105.6891),
    ownerId: 'owner-1',
    owner: { fullName: 'Nghệ nhân A', email: 'a@vcraft.vn' },
  };
  const change: Record<string, unknown> = {
    id: 'c1',
    shopId: 's1',
    proposedName: null,
    proposedAddress: null,
    proposedLatitude: null,
    proposedLongitude: null,
    status: 'PENDING',
    reason: null,
    reviewerId: null,
    createdAt: new Date(),
    decidedAt: null,
    ...proposed,
  };
  const notices: { template: string; body: string }[] = [];
  const db = {
    shopChange: {
      findUnique: jest.fn(() => Promise.resolve({ ...change, shop: { ...shop }, reviewer: null })),
      findMany: jest.fn(() => Promise.resolve([])),
      updateMany: jest.fn(({ where, data }) => {
        if (change.status !== where.status) return Promise.resolve({ count: 0 });
        Object.assign(change, data);
        return Promise.resolve({ count: 1 });
      }),
    },
    shop: {
      update: jest.fn(({ data }) => {
        Object.assign(shop, data);
        return Promise.resolve(shop);
      }),
    },
  };
  const prisma = { ...db, $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(db)) };
  const outbox = {
    emit: jest.fn((_tx, input: { recipients: { template: string; body: string }[] }) => {
      notices.push(...input.recipients);
      return Promise.resolve();
    }),
  };
  const service = new AdminShopChangesService(
    prisma as unknown as PrismaService,
    outbox as unknown as OutboxService,
  );
  return { service, shop, change, notices };
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    return (err as BusinessException).code;
  }
  return null;
}

describe('AdminShopChangesService (UC-02 Alt-05)', () => {
  it('shows current and proposed values side by side', async () => {
    const { service } = setup({ proposedName: 'Xưởng Mây Mới' });
    const view = await service.detail('c1');
    expect(view.kinds).toEqual(['NAME']);
    expect(view.current).toMatchObject({ name: 'Xưởng Mây Cũ', latitude: 20.9164 });
    expect(view.proposed).toMatchObject({ name: 'Xưởng Mây Mới', address: null });
  });

  it('AC-06: approving a name change renames the shop and sends NT-UC02-04', async () => {
    const { service, shop, change, notices } = setup({ proposedName: 'Xưởng Mây Mới' });
    await service.decide('c1', admin, { decision: 'APPROVE' });
    expect(shop.name).toBe('Xưởng Mây Mới');
    expect(shop.address).toBe('Xóm Bãi, Phú Vinh');
    expect(change).toMatchObject({ status: 'APPROVED', reviewerId: 'mod-1', reason: null });
    expect(notices).toEqual([
      expect.objectContaining({
        template: 'NT-UC02-04',
        body: 'Thông tin mới của xưởng Xưởng Mây Mới đã được áp dụng.',
      }),
    ]);
  });

  it('Alt-05 step 3: approving an address change moves the address and the pin together', async () => {
    const { service, shop } = setup({
      proposedAddress: 'Xóm Đình, Phú Vinh',
      proposedLatitude: new Prisma.Decimal(20.918),
      proposedLongitude: new Prisma.Decimal(105.6912),
    });
    await service.decide('c1', admin, { decision: 'APPROVE' });
    expect(shop.address).toBe('Xóm Đình, Phú Vinh');
    expect(Number(shop.latitude)).toBe(20.918);
    expect(Number(shop.longitude)).toBe(105.6912);
    expect(shop.name).toBe('Xưởng Mây Cũ');
  });

  it('AC-06: rejecting keeps the shop as it is and sends NT-UC02-05 with the reason', async () => {
    const { service, shop, change, notices } = setup({ proposedName: 'Xưởng Mây Mới' });
    await service.decide('c1', admin, {
      decision: 'REJECT',
      reason: '  Tên mới trùng với một xưởng khác trong làng.  ',
    });
    expect(shop.name).toBe('Xưởng Mây Cũ');
    expect(change).toMatchObject({
      status: 'REJECTED',
      reason: 'Tên mới trùng với một xưởng khác trong làng.',
    });
    expect(notices[0]).toMatchObject({
      template: 'NT-UC02-05',
      body: 'Yêu cầu đổi thông tin của xưởng Xưởng Mây Cũ bị từ chối: Tên mới trùng với một xưởng khác trong làng.',
    });
  });

  it('Alt-03: rejecting without a 10-500 character reason gives ERR-UC02-01', async () => {
    const { service, change } = setup({ proposedName: 'Xưởng Mây Mới' });
    expect(await codeOf(service.decide('c1', admin, { decision: 'REJECT', reason: 'ngắn' }))).toBe(
      'ERR-UC02-01',
    );
    expect(change.status).toBe('PENDING');
  });

  it('BR-5: when two admins decide, the first wins and the second gets ERR-UC02-02', async () => {
    const { service, shop } = setup({ proposedName: 'Xưởng Mây Mới' });
    await service.decide('c1', admin, { decision: 'APPROVE' });
    expect(
      await codeOf(
        service.decide('c1', otherAdmin, {
          decision: 'REJECT',
          reason: 'Tên mới trùng với một xưởng khác trong làng.',
        }),
      ),
    ).toBe('ERR-UC02-02');
    expect(shop.name).toBe('Xưởng Mây Mới');
  });
});
