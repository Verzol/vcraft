import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CancelOrderDto } from './dto/order.dto';
import { CustomOrderCancelService } from './custom-order-cancel.service';
import { OrderCancelService } from './order-cancel.service';
import { OrderManagementService } from './order-management.service';
import { OrderPaymentService } from './order-payment.service';
import { RefundService } from './refund.service';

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
const admin = { id: 'adm', accountType: 'ADMIN', shopId: 's1' } as unknown as AuthenticatedUser;

/** One ready order with 3 "Giỏ mây đan hoa cúc" and 1 "Khay trà", in memory. */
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
    recipientSnapshot: { fullName: 'Nguyễn Văn A', phone: '0912345678' },
    shop: { ownerId: 'u-shop' },
    ...patch,
  };
  const lines = [
    {
      id: 'l1',
      productId: 'p1',
      quantity: 3,
      restockedQty: 0,
      productSnapshot: { name: 'Giỏ mây đan hoa cúc' },
    },
    {
      id: 'l2',
      productId: 'p2',
      quantity: 1,
      restockedQty: 0,
      productSnapshot: { name: 'Khay trà' },
    },
  ];
  const stock: Record<string, number> = { p1: 5, p2: 0 };
  const events: Record<string, unknown>[] = [];
  const attempts = [{ orderId: 'o1', status: 'PENDING' }];
  const notices: { template: string; userId: string; body: string }[] = [];
  const owns = (where: { OR: { buyerId?: string; shopId?: string }[] }) =>
    where.OR.some(
      (c) => (c.buyerId && c.buyerId === order.buyerId) || (c.shopId && c.shopId === order.shopId),
    );
  const db = {
    $queryRaw: jest.fn(() => Promise.resolve([])),
    order: {
      findFirst: jest.fn(({ where }) =>
        Promise.resolve(where.id === order.id && owns(where) ? order : null),
      ),
      findUniqueOrThrow: jest.fn(() => Promise.resolve({ ...order, lines })),
      update: jest.fn(({ data }) => {
        Object.assign(order, data);
        return Promise.resolve(order);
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
        stock[where.id as string] += data.availableQty.increment;
        return Promise.resolve({});
      }),
    },
    paymentAttempt: {
      updateMany: jest.fn(({ data }) => {
        attempts.forEach((a) => Object.assign(a, data));
        return Promise.resolve({ count: attempts.length });
      }),
    },
    orderEvent: {
      create: jest.fn(({ data }) => {
        events.push(data);
        return Promise.resolve({});
      }),
    },
  };
  const prisma = { ...db, $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(db)) };
  const outbox = {
    emit: jest.fn((_tx, input: { recipients: typeof notices }) => {
      notices.push(...input.recipients);
      return Promise.resolve();
    }),
  };
  const refunds = { queue: jest.fn(() => Promise.resolve(null)) };
  const orders = { detail: jest.fn(() => Promise.resolve({ state: order.state })) };
  const payments = { refresh: jest.fn(() => Promise.resolve()) };
  const customs = { cancel: jest.fn(() => Promise.resolve({ state: 'CANCELLED' })) };
  const service = new OrderCancelService(
    prisma as unknown as PrismaService,
    outbox as unknown as OutboxService,
    refunds as unknown as RefundService,
    orders as unknown as OrderManagementService,
    payments as unknown as OrderPaymentService,
    customs as unknown as CustomOrderCancelService,
  );
  return { service, order, lines, stock, events, attempts, notices, refunds, payments, customs };
}

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    return (err as BusinessException).getResponse() as unknown as string;
  }
  return 'no error';
}

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    const body = (err as BusinessException).getResponse() as { code: string };
    return { code: body.code, status: (err as BusinessException).getStatus() };
  }
  return null;
}

describe('OrderCancelService (UC-33 ready orders)', () => {
  it('AC-01: buyer cancels a COD order waiting for confirmation; stock back, workshop told', async () => {
    const { service, order, stock, events, notices, refunds } = setup();
    await service.cancel(buyer, 'o1', { fromState: 'PENDING_CONFIRM' } as CancelOrderDto);
    expect(order.state).toBe('CANCELLED');
    expect(stock).toEqual({ p1: 8, p2: 1 });
    expect(events[0]).toMatchObject({ action: 'BUYER_CANCEL', actorId: 'b1', reason: null });
    expect(notices.map((n) => n.template)).toEqual(['NT-UC33-01']);
    expect(notices[0].userId).toBe('u-shop');
    expect(refunds.queue).not.toHaveBeenCalled();
  });

  it('AC-02: a paid order is refunded through the gateway (BUYER_CANCELLED)', async () => {
    const { service, refunds } = setup({ paymentMethod: 'ONLINE', paymentState: 'PAID' });
    await service.cancel(buyer, 'o1', {} as CancelOrderDto);
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'BUYER_CANCELLED');
  });

  it('AC-04: the buyer cannot cancel a preparing order (ERR-UC33-01)', async () => {
    const { service, order } = setup({ state: 'PREPARING' });
    expect(await errorOf(service.cancel(buyer, 'o1', {} as CancelOrderDto))).toEqual({
      code: 'ERR-UC33-01',
      status: 409,
    });
    expect(order.state).toBe('PREPARING');
  });

  it('AC-05: workshop cancels a paid preparing order; full stock back, NT-UC33-02 with refund note', async () => {
    const { service, order, stock, notices, refunds } = setup({
      state: 'PREPARING',
      paymentMethod: 'ONLINE',
      paymentState: 'PAID',
    });
    await service.cancel(artisan, 'o1', { reason: 'Hết nguyên liệu mây loại 1' } as CancelOrderDto);
    expect(order.state).toBe('CANCELLED');
    expect(stock).toEqual({ p1: 8, p2: 1 });
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'SHOP_CANCELLED');
    expect(notices).toEqual([
      expect.objectContaining({
        template: 'NT-UC33-02',
        userId: 'b1',
        body: 'Xưởng đã hủy đơn hàng MH-2026-0007. Lý do: Hết nguyên liệu mây loại 1. Số tiền đã thanh toán sẽ được hoàn lại.',
      }),
    ]);
  });

  it('AC-06: a COD order has no refund sentence', async () => {
    const { service, notices } = setup({ state: 'PREPARING' });
    await service.cancel(artisan, 'o1', {
      reason: 'Hết nguyên liệu mây loại 1.',
    } as CancelOrderDto);
    expect(notices[0].body).toBe(
      'Xưởng đã hủy đơn hàng MH-2026-0007. Lý do: Hết nguyên liệu mây loại 1.',
    );
  });

  it('AC-07: the workshop must give a 10–500 character reason (ERR-UC33-03)', async () => {
    const { service, order } = setup({ state: 'PREPARING' });
    for (const reason of [undefined, '   ', 'ngắn', 'x'.repeat(501)]) {
      expect(
        (await errorOf(service.cancel(artisan, 'o1', { reason } as CancelOrderDto)))?.code,
      ).toBe('ERR-UC33-03');
    }
    expect(order.state).toBe('PREPARING');
  });

  it('a buyer reason is optional but still 10–500 characters when typed', async () => {
    const { service } = setup();
    expect(
      (await errorOf(service.cancel(buyer, 'o1', { reason: 'x'.repeat(501) } as CancelOrderDto)))
        ?.code,
    ).toBe('ERR-UC33-03');
  });

  it('AC-08: nobody cancels from SHIPPING on', async () => {
    for (const state of ['SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REJECTED']) {
      const { service } = setup({ state });
      expect((await errorOf(service.cancel(buyer, 'o1', {} as CancelOrderDto)))?.code).toBe(
        'ERR-UC33-01',
      );
      expect(
        (
          await errorOf(
            service.cancel(artisan, 'o1', { reason: 'Lý do đủ dài ở đây' } as CancelOrderDto),
          )
        )?.code,
      ).toBe('ERR-UC33-01');
    }
  });

  it('the workshop cannot cancel an order it has not confirmed (it rejects instead)', async () => {
    const { service } = setup();
    expect(
      (
        await errorOf(
          service.cancel(artisan, 'o1', { reason: 'Lý do đủ dài ở đây' } as CancelOrderDto),
        )
      )?.code,
    ).toBe('ERR-UC33-01');
  });

  it('AC-09: buyer cancels while waiting for payment; open transaction closed, workshop not told', async () => {
    const { service, order, stock, attempts, notices, payments } = setup({
      state: 'PENDING_PAYMENT',
      paymentMethod: 'ONLINE',
    });
    await service.cancel(buyer, 'o1', {} as CancelOrderDto);
    // Asks the gateway first, so a payment it already took is not stranded.
    expect(payments.refresh).toHaveBeenCalledWith('o1');
    expect(order.state).toBe('CANCELLED');
    expect(stock).toEqual({ p1: 8, p2: 1 });
    expect(attempts[0].status).toBe('EXPIRED');
    expect(notices).toEqual([]);
  });

  it('AC-22: the workshop confirmed meanwhile, so the stale cancel fails (ERR-UC33-02)', async () => {
    const { service, order } = setup({ state: 'PREPARING' });
    expect(
      await errorOf(
        service.cancel(buyer, 'o1', { fromState: 'PENDING_CONFIRM' } as CancelOrderDto),
      ),
    ).toEqual({ code: 'ERR-UC33-02', status: 409 });
    expect(order.state).toBe('PREPARING');
  });

  it('AC-24: another buyer, another workshop or Admin get ERR-UC33-05 as 404', async () => {
    for (const user of [otherBuyer, otherArtisan, admin]) {
      const { service } = setup();
      expect(await errorOf(service.cancel(user, 'o1', {} as CancelOrderDto))).toEqual({
        code: 'ERR-UC33-05',
        status: 404,
      });
    }
  });

  it('hands a custom order to its own service, never touching stock', async () => {
    const { service, stock, customs, events } = setup({
      kind: 'CUSTOM',
      state: 'PENDING_PRODUCTION',
    });
    await service.cancel(buyer, 'o1', {} as CancelOrderDto);
    expect(customs.cancel).toHaveBeenCalledWith(buyer, 'o1', 'buyer', {});
    expect(stock).toEqual({ p1: 5, p2: 0 });
    expect(events).toEqual([]);
    expect(await errorOf(service.cancel(otherBuyer, 'o1', {} as CancelOrderDto))).toEqual({
      code: 'ERR-UC33-05',
      status: 404,
    });
  });

  it('AC-26: a paused workshop still cancels its preparing order', async () => {
    const { service, order } = setup({ state: 'PREPARING' });
    await service.cancel(artisan, 'o1', { reason: 'Xưởng tạm nghỉ sửa chữa' } as CancelOrderDto);
    expect(order.state).toBe('CANCELLED');
  });

  it('AC-28: notifications never carry the recipient name or phone', async () => {
    const { service, notices } = setup({ state: 'PREPARING' });
    await service.cancel(artisan, 'o1', { reason: 'Hết nguyên liệu mây loại 1' } as CancelOrderDto);
    const text = notices.map((n) => n.body).join(' ');
    expect(text).not.toContain('Nguyễn Văn A');
    expect(text).not.toContain('0912345678');
  });

  it('AC-31: 1 damaged item stays off sale and is written in the history', async () => {
    const { service, stock, lines, events } = setup({ state: 'PREPARING' });
    await service.cancel(artisan, 'o1', {
      reason: 'Một chiếc bị nứt khi đóng gói',
      lines: [{ lineId: 'l1', restockQty: 2 }],
    } as CancelOrderDto);
    expect(stock).toEqual({ p1: 7, p2: 1 });
    expect(lines.map((l) => l.restockedQty)).toEqual([2, 1]);
    expect(events.map((e) => e.action)).toEqual(['SHOP_CANCEL', 'DAMAGED']);
    expect(events[1].reason).toBe('Giỏ mây đan hoa cúc: 1');
  });

  it('AC-32: a quantity that is not an integer from 0 to the ordered one fails (ERR-UC33-07)', async () => {
    for (const restockQty of [5, -1, 'abc', 1.5, null]) {
      const { service, order, stock } = setup({ state: 'PREPARING' });
      const err = await errorOf(
        service.cancel(artisan, 'o1', {
          reason: 'Một chiếc bị nứt khi đóng gói',
          lines: [{ lineId: 'l1', restockQty }],
        } as CancelOrderDto),
      );
      expect(err).toEqual({ code: 'ERR-UC33-07', status: 422 });
      expect(order.state).toBe('PREPARING');
      expect(stock.p1).toBe(5);
    }
  });

  it('AC-33: buyer cancel always puts the full quantity back, even if lines are sent', async () => {
    const { service, stock, events } = setup();
    await service.cancel(buyer, 'o1', {
      lines: [{ lineId: 'l1', restockQty: 0 }],
    } as CancelOrderDto);
    expect(stock).toEqual({ p1: 8, p2: 1 });
    expect(events.map((e) => e.action)).toEqual(['BUYER_CANCEL']);
  });

  it('ERR-UC33-07 names the product and its quantity', async () => {
    const { service } = setup({ state: 'PREPARING' });
    const body = await code(
      service.cancel(artisan, 'o1', {
        reason: 'Một chiếc bị nứt khi đóng gói',
        lines: [{ lineId: 'l1', restockQty: 9 }],
      } as CancelOrderDto),
    );
    expect(body).toMatchObject({
      message: 'Số lượng trả về của Giỏ mây đan hoa cúc phải là số nguyên từ 0 đến 3.',
    });
  });
});
