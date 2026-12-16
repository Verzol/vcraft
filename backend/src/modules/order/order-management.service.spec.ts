import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { OrderTransitionDto } from './dto/order.dto';
import { CONFIRM_EXPIRED_REASON, OrderManagementService } from './order-management.service';
import { RefundService } from './refund.service';

const DAY = 24 * 60 * 60 * 1000;

const buyer = { id: 'b1', accountType: 'BUYER', shopId: null } as unknown as AuthenticatedUser;
const otherBuyer = { id: 'b2', accountType: 'BUYER', shopId: null } as unknown as AuthenticatedUser;
const artisan = {
  id: 'u-shop',
  accountType: 'ARTISAN',
  shopId: 's1',
} as unknown as AuthenticatedUser;
const otherArtisan = {
  id: 'u-shop2',
  accountType: 'ARTISAN',
  shopId: 's2',
} as unknown as AuthenticatedUser;
const admin = { id: 'adm', accountType: 'ADMIN', shopId: null } as unknown as AuthenticatedUser;

/** One ready order in memory, enough for UC-32 transitions and jobs. */
function setup(patch: Record<string, unknown> = {}) {
  const order: Record<string, unknown> = {
    id: 'o1',
    buyerId: 'b1',
    shopId: 's1',
    code: 'MH-2026-0007',
    kind: 'READY',
    state: 'PENDING_CONFIRM',
    paymentMethod: 'COD',
    paymentState: 'UNPAID',
    deliveryMethod: 'SHOP_DELIVERY',
    amount: 485000n,
    confirmDueAt: new Date(Date.now() + DAY),
    deliveredAt: null,
    paymentDueAt: null,
    note: null,
    createdAt: new Date(),
    deliverySnapshot: { method: 'SHOP_DELIVERY', fee: 35000, shopAddress: 'Phú Vinh' },
    recipientSnapshot: { fullName: 'Nguyễn Văn A', phone: '0912345678' },
    shop: { id: 's1', name: 'Xưởng', slug: 'xuong', address: 'Phú Vinh', ownerId: 'u-shop' },
    paymentAttempts: [],
    ...patch,
  };
  const lines = [
    {
      id: 'l1',
      orderId: 'o1',
      productId: 'p1',
      quantity: 2,
      restockedQty: 0,
      unitPrice: 225000n,
      productSnapshot: { name: 'Khay trà', slug: 'khay-tra', image: null },
      product: { visibility: 'PUBLISHED', shop: { status: 'ACTIVE' } },
    },
  ];
  const stock = { p1: 5 };
  const events: Record<string, unknown>[] = [];
  const notices: string[] = [];
  const noticeBodies: string[] = [];
  const owns = (where: { buyerId?: string; OR?: { buyerId?: string; shopId?: string }[] }) =>
    !where.OR ||
    where.OR.some(
      (c) => (c.buyerId && c.buyerId === order.buyerId) || (c.shopId && c.shopId === order.shopId),
    );
  const full = () => ({ ...order, lines, events: [...events].reverse() });
  const db = {
    $queryRaw: jest.fn(() => Promise.resolve([])),
    order: {
      findFirst: jest.fn(({ where }) =>
        Promise.resolve(where.id === order.id && owns(where) ? full() : null),
      ),
      findUniqueOrThrow: jest.fn(() => Promise.resolve(full())),
      findMany: jest.fn(({ where, include }) => {
        // GET /orders: one full row with the list includes.
        if (include?.lines) {
          return Promise.resolve([
            {
              ...order,
              note: 'Gói kỹ giúp tôi',
              _count: { lines: 3 },
              lines: lines.slice(0, 1),
              events: [{ occurredAt: new Date('2026-12-16T05:00:00Z') }],
            },
          ]);
        }
        if (where.state && where.state !== order.state) return Promise.resolve([]);
        const due = where.confirmDueAt?.lte ?? where.deliveredAt?.lte;
        const at = (where.confirmDueAt ? order.confirmDueAt : order.deliveredAt) as Date | null;
        if (due && (!at || at > due)) return Promise.resolve([]);
        return Promise.resolve([{ id: order.id }]);
      }),
      update: jest.fn(({ data }) => {
        Object.assign(order, data);
        return Promise.resolve(order);
      }),
      updateMany: jest.fn(({ where, data }) => {
        if (where.state !== order.state) return Promise.resolve({ count: 0 });
        Object.assign(order, data);
        return Promise.resolve({ count: 1 });
      }),
    },
    orderLine: {
      findMany: jest.fn(() => Promise.resolve(lines)),
      update: jest.fn(({ where, data }) => {
        Object.assign(
          lines.find((l) => l.id === where.id)!,
          data,
        );
        return Promise.resolve({});
      }),
    },
    product: {
      update: jest.fn(({ where, data }) => {
        stock[where.id as 'p1'] += data.availableQty.increment;
        return Promise.resolve({});
      }),
    },
    orderEvent: {
      create: jest.fn(({ data }) => {
        events.push({ actorId: null, reason: null, occurredAt: new Date(), ...data });
        return Promise.resolve({});
      }),
    },
  };
  const prisma = { ...db, $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(db)) };
  const outbox = {
    emit: jest.fn((_tx, input: { recipients: { template: string; body: string }[] }) => {
      notices.push(...input.recipients.map((r) => r.template));
      noticeBodies.push(...input.recipients.map((r) => r.body));
      return Promise.resolve();
    }),
  };
  const refunds = { queue: jest.fn(() => Promise.resolve(null)) };
  const service = new OrderManagementService(
    prisma as unknown as PrismaService,
    outbox as unknown as OutboxService,
    refunds as unknown as RefundService,
  );
  return { service, order, lines, stock, events, notices, noticeBodies, refunds };
}

const act = (action: OrderTransitionDto['action'], extra: Partial<OrderTransitionDto> = {}) =>
  ({ action, ...extra }) as OrderTransitionDto;

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    return (err as BusinessException).code;
  }
  return null;
}

describe('OrderManagementService (UC-32)', () => {
  it('AC-01: workshop confirms, order PREPARING with history, buyer gets NT-UC32-01', async () => {
    const { service, order, events, notices } = setup();
    const view = await service.transition(artisan, 'o1', act('CONFIRM'));
    expect(order.state).toBe('PREPARING');
    expect(events[0]).toMatchObject({ action: 'CONFIRM', actorId: 'u-shop', toState: 'PREPARING' });
    expect(notices).toEqual(['NT-UC32-01']);
    expect(view.role).toBe('seller');
    expect(view.allowedActions).toEqual(['START_DELIVERY']);
    expect(view.history[0].actor).toBe('SHOP');
  });

  it('AC-02, AC-03: start delivery, then delivered with cash collected marks COD paid', async () => {
    const { service, order, notices } = setup({ state: 'PREPARING' });
    await service.transition(artisan, 'o1', act('START_DELIVERY'));
    expect(order.state).toBe('SHIPPING');
    await service.transition(artisan, 'o1', act('MARK_DELIVERED', { cashCollected: true }));
    expect(order).toMatchObject({ state: 'DELIVERED', paymentState: 'PAID' });
    expect(order.deliveredAt).toBeInstanceOf(Date);
    expect(order.balanceCollectedAt).toBeInstanceOf(Date);
    expect(notices).toEqual(['NT-UC32-03', 'NT-UC32-04']);
  });

  it('AC-04: COD delivered without the cash check is refused with ERR-UC32-04', async () => {
    const { service, order } = setup({ state: 'SHIPPING' });
    expect(await codeOf(service.transition(artisan, 'o1', act('MARK_DELIVERED')))).toBe(
      'ERR-UC32-04',
    );
    expect(order).toMatchObject({ state: 'SHIPPING', paymentState: 'UNPAID' });
  });

  it('AC-05: an online paid order is delivered without the cash check', async () => {
    const { service, order } = setup({
      state: 'SHIPPING',
      paymentMethod: 'ZALOPAY',
      paymentState: 'PAID',
    });
    await service.transition(artisan, 'o1', act('MARK_DELIVERED'));
    expect(order).toMatchObject({ state: 'DELIVERED', paymentState: 'PAID' });
    expect(order.balanceCollectedAt).toBeUndefined();
  });

  it('AC-06: buyer confirms receipt, order COMPLETED, workshop gets NT-UC32-08', async () => {
    const { service, order, notices } = setup({ state: 'DELIVERED', deliveredAt: new Date() });
    await service.transition(buyer, 'o1', act('CONFIRM_RECEIVED'));
    expect(order.state).toBe('COMPLETED');
    expect(notices).toEqual(['NT-UC32-08']);
  });

  it('AC-08: reject with a reason restocks and sends NT-UC32-02 with the reason', async () => {
    const { service, order, stock, notices, noticeBodies, refunds, events } = setup();
    await service.transition(artisan, 'o1', act('REJECT', { reason: '  Hết nguyên liệu mây.  ' }));
    expect(order.state).toBe('REJECTED');
    expect(stock.p1).toBe(7);
    expect(events[0].reason).toBe('Hết nguyên liệu mây.');
    expect(notices).toEqual(['NT-UC32-02']);
    expect(noticeBodies[0]).toBe(
      'Xưởng đã từ chối đơn hàng MH-2026-0007. Lý do: Hết nguyên liệu mây.',
    );
    expect(refunds.queue).not.toHaveBeenCalled();
  });

  it('AC-09: rejecting an online paid order queues the refund; payment stays PAID (AC-29)', async () => {
    const { service, order, refunds } = setup({ paymentMethod: 'ZALOPAY', paymentState: 'PAID' });
    await service.transition(
      artisan,
      'o1',
      act('REJECT', { reason: 'Không giao được tới xã này' }),
    );
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'SHOP_REJECTED');
    expect(order).toMatchObject({ state: 'REJECTED', paymentState: 'PAID' });
  });

  it('AC-10: an empty or short reason is refused with ERR-UC32-02', async () => {
    const { service, order } = setup();
    expect(await codeOf(service.transition(artisan, 'o1', act('REJECT', { reason: '' })))).toBe(
      'ERR-UC32-02',
    );
    expect(await codeOf(service.transition(artisan, 'o1', act('REJECT', { reason: 'ngắn' })))).toBe(
      'ERR-UC32-02',
    );
    expect(order.state).toBe('PENDING_CONFIRM');
  });

  it('AC-11: past 3 days the order is cancelled, restocked, NT-UC32-06 and NT-UC32-07 sent', async () => {
    const { service, order, stock, notices, events } = setup({
      confirmDueAt: new Date(Date.now() - 1000),
    });
    expect(await service.expireUnconfirmed()).toBe(1);
    expect(order.state).toBe('CANCELLED');
    expect(stock.p1).toBe(7);
    expect(events[0]).toMatchObject({ actorId: null, reason: CONFIRM_EXPIRED_REASON });
    expect(notices).toEqual(['NT-UC32-06', 'NT-UC32-07']);
    expect(await service.expireUnconfirmed()).toBe(0);
  });

  it('AC-11: an order still inside the 3 days is left alone', async () => {
    const { service, order } = setup();
    expect(await service.expireUnconfirmed()).toBe(0);
    expect(order.state).toBe('PENDING_CONFIRM');
  });

  it('AC-12: an expired online paid order queues the refund', async () => {
    const { service, refunds } = setup({
      paymentMethod: 'ZALOPAY',
      paymentState: 'PAID',
      confirmDueAt: new Date(Date.now() - 1000),
    });
    await service.expireUnconfirmed();
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'CONFIRM_EXPIRED');
  });

  it('AC-07: delivered 7 days ago completes by itself, NT-UC32-05 and NT-UC32-08 sent', async () => {
    const { service, order, notices } = setup({
      state: 'DELIVERED',
      deliveredAt: new Date(Date.now() - 7 * DAY - 1000),
    });
    expect(await service.autoComplete()).toBe(1);
    expect(order.state).toBe('COMPLETED');
    expect(notices).toEqual(['NT-UC32-05', 'NT-UC32-08']);
  });

  it('AC-07: delivered 6 days ago is not completed yet', async () => {
    const { service, order } = setup({
      state: 'DELIVERED',
      deliveredAt: new Date(Date.now() - 6 * DAY),
    });
    expect(await service.autoComplete()).toBe(0);
    expect(order.state).toBe('DELIVERED');
  });

  it('AC-13, AC-14: pickup goes straight to DELIVERED; start delivery is refused', async () => {
    const { service, order } = setup({ state: 'PREPARING', deliveryMethod: 'PICKUP' });
    expect(await codeOf(service.transition(artisan, 'o1', act('START_DELIVERY')))).toBe(
      'ERR-UC32-03',
    );
    await service.transition(artisan, 'o1', act('MARK_DELIVERED', { cashCollected: true }));
    expect(order.state).toBe('DELIVERED');
  });

  it('AC-15: a page showing an older state gets ERR-UC32-01', async () => {
    const { service, order } = setup({ state: 'CANCELLED' });
    expect(
      await codeOf(
        service.transition(artisan, 'o1', act('CONFIRM', { fromState: 'PENDING_CONFIRM' })),
      ),
    ).toBe('ERR-UC32-01');
    expect(order.state).toBe('CANCELLED');
  });

  it('AC-16: confirm receipt before delivery is refused with ERR-UC32-03', async () => {
    const { service, order } = setup();
    expect(await codeOf(service.transition(buyer, 'o1', act('CONFIRM_RECEIVED')))).toBe(
      'ERR-UC32-03',
    );
    expect(order.state).toBe('PENDING_CONFIRM');
  });

  it('BR-14, BR-10: list rows show the first item; only the workshop gets recipient fields', async () => {
    const { service } = setup({
      recipientSnapshot: {
        fullName: 'Nguyễn Văn A',
        phone: '0912345678',
        wardName: 'Phường Ba Đình',
        provinceName: 'Thành phố Hà Nội',
      },
    });
    const seller = (await service.list(artisan, { role: 'seller' })).items[0];
    expect(seller).toMatchObject({
      firstItem: { name: 'Khay trà', image: null },
      otherItemCount: 2,
      recipientName: 'Nguyễn Văn A',
      area: 'Phường Ba Đình, Hà Nội',
      hasNote: true,
    });
    expect(seller).not.toHaveProperty('phone');
    const own = (await service.list(buyer, { role: 'buyer' })).items[0];
    expect(own).not.toHaveProperty('recipientName');
    expect(own).not.toHaveProperty('hasNote');
  });

  it('AC-17: another workshop, another buyer or an admin cannot see the order', async () => {
    const { service } = setup();
    expect(await codeOf(service.detail(otherArtisan, 'o1'))).toBe('ERR-UC32-05');
    expect(await codeOf(service.detail(otherBuyer, 'o1'))).toBe('ERR-UC32-05');
    expect(await codeOf(service.detail(admin, 'o1'))).toBe('ERR-UC32-05');
    expect(await codeOf(service.list(admin, { role: 'buyer' }))).toBe('ERR-UC32-05');
    expect(await codeOf(service.list(buyer, { role: 'seller' }))).toBe('ERR-UC32-05');
  });

  it('AC-22: a paused workshop still moves its orders on', async () => {
    const { service, order } = setup({ state: 'PREPARING' });
    order.shop = { ...(order.shop as object), status: 'PAUSED' };
    await service.transition(artisan, 'o1', act('START_DELIVERY'));
    expect(order.state).toBe('SHIPPING');
  });

  it('AC-25: notices carry the order code only, no recipient name, phone or address', async () => {
    const { service, noticeBodies } = setup();
    await service.transition(artisan, 'o1', act('CONFIRM'));
    await service.transition(artisan, 'o1', act('START_DELIVERY'));
    await service.transition(artisan, 'o1', act('MARK_DELIVERED', { cashCollected: true }));
    await service.transition(buyer, 'o1', act('CONFIRM_RECEIVED'));
    for (const body of noticeBodies) {
      expect(body).toContain('MH-2026-0007');
      expect(body).not.toMatch(/Nguyễn Văn A|0912345678/);
    }
  });

  it('AC-26: a hidden product shows its snapshot without a link', async () => {
    const { service, lines } = setup();
    lines[0].product = { visibility: 'HIDDEN', shop: { status: 'ACTIVE' } };
    const view = await service.detail(buyer, 'o1');
    expect(view.lines[0]).toMatchObject({ name: 'Khay trà', slug: null, unitPrice: 225000 });
  });

  it('AC-28: a buyer cannot use workshop actions; a workshop cannot confirm receipt', async () => {
    const { service, order } = setup();
    expect(await codeOf(service.transition(buyer, 'o1', act('CONFIRM')))).toBe('ERR-UC32-05');
    order.state = 'DELIVERED';
    expect(await codeOf(service.transition(artisan, 'o1', act('CONFIRM_RECEIVED')))).toBe(
      'ERR-UC32-05',
    );
  });
});
