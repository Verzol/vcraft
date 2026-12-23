import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IPaymentGateway, RefundResult } from '../payment/payment-gateway.interface';
import { REFUND_RETRY_DELAYS_MS, RefundService } from './refund.service';

/** One refund of a paid order in memory. */
function setup(results: RefundResult[], notified = true, lookup: RefundResult['state'] = 'FAILED') {
  const order = {
    id: 'o1',
    buyerId: 'b1',
    code: 'MH-2026-0007',
    state: 'REJECTED',
    paymentState: 'PAID',
    shop: { ownerId: 'u-shop' },
    events: notified ? [{ toState: 'PENDING_CONFIRM' }] : [],
  };
  const payment = { id: 'a1', orderId: 'o1', reference: 'ref-1', amount: 485000n, order };
  const refund: Record<string, unknown> = {
    id: 'r1',
    paymentId: 'a1',
    reason: 'SHOP_REJECTED',
    idempotencyKey: 'a1:SHOP_REJECTED',
    amount: 485000n,
    state: 'PENDING',
    retryCount: 0,
    nextRetryAt: null,
    payment,
  };
  const notices: string[] = [];
  const events: string[] = [];
  const db = {
    refund: {
      findMany: jest.fn(({ where }) => {
        const due =
          refund.state === where.state &&
          (refund.nextRetryAt === null ||
            (refund.nextRetryAt as Date) <= where.OR[1].nextRetryAt.lte);
        return Promise.resolve(due ? [refund] : []);
      }),
      update: jest.fn(({ data }) => {
        const { retryCount, ...rest } = data;
        if (retryCount) refund.retryCount = (refund.retryCount as number) + retryCount.increment;
        Object.assign(refund, rest);
        return Promise.resolve(refund);
      }),
      updateMany: jest.fn(({ where, data }) => {
        if (refund.state !== where.state) return Promise.resolve({ count: 0 });
        Object.assign(refund, data);
        return Promise.resolve({ count: 1 });
      }),
      findUniqueOrThrow: jest.fn(() => Promise.resolve(refund)),
    },
    orderEvent: { create: jest.fn(({ data }) => (events.push(data.action), Promise.resolve({}))) },
    order: {
      update: jest.fn(({ data }) => {
        Object.assign(order, data);
        return Promise.resolve(order);
      }),
    },
  };
  const prisma = { ...db, $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(db)) };
  const outbox = {
    emit: jest.fn((_tx, input: { recipients: { template: string }[] }) => {
      notices.push(...input.recipients.map((r) => r.template));
      return Promise.resolve();
    }),
  };
  const queue = [...results];
  const gateway = {
    provider: 'mock',
    refund: jest.fn(() => Promise.resolve(queue.shift() ?? { state: 'FAILED', error: 'down' })),
    queryRefund: jest.fn(() => Promise.resolve(lookup)),
  } as unknown as IPaymentGateway;
  const service = new RefundService(
    prisma as unknown as PrismaService,
    outbox as unknown as OutboxService,
    gateway,
  );
  return { service, refund, order, notices, events, gateway, db };
}

describe('RefundService (UC-33 Alt-08)', () => {
  it('gateway confirms: refund SUCCEEDED, order REFUNDED, NT-UC33-08 and NT-UC33-09 sent', async () => {
    const { service, refund, order, notices, gateway } = setup([{ state: 'SUCCEEDED' }]);
    expect(await service.processDue()).toBe(1);
    expect(gateway.refund).toHaveBeenCalledWith(
      expect.objectContaining({ idempotencyKey: 'a1:SHOP_REJECTED', paymentReference: 'ref-1' }),
    );
    expect(refund.state).toBe('SUCCEEDED');
    expect(order).toMatchObject({ state: 'REJECTED', paymentState: 'REFUNDED' });
    expect(notices).toEqual(['NT-UC33-08', 'NT-UC33-09']);
  });

  it('the workshop is not told when it never heard about the order (late payment)', async () => {
    const { service, notices } = setup([{ state: 'SUCCEEDED' }], false);
    await service.processDue();
    expect(notices).toEqual(['NT-UC33-08']);
  });

  it('a failure keeps the order as it is and retries after 1 minute (BR-11)', async () => {
    const { service, refund, order } = setup([{ state: 'FAILED', error: 'timeout' }]);
    const now = new Date();
    expect(await service.processDue(now)).toBe(0);
    expect(refund).toMatchObject({ state: 'PENDING', retryCount: 1, lastError: 'timeout' });
    expect((refund.nextRetryAt as Date).getTime()).toBe(now.getTime() + 60_000);
    expect(order.paymentState).toBe('PAID');
    // Not due yet: nothing is sent again.
    expect(await service.processDue(now)).toBe(0);
  });

  it('after 5 retries the refund stops as FAILED; payment state is unchanged', async () => {
    const { service, refund, order, gateway } = setup([]);
    let now = Date.now();
    for (let i = 0; i <= REFUND_RETRY_DELAYS_MS.length; i += 1) {
      await service.processDue(new Date(now));
      now += 7 * 60 * 60 * 1000;
    }
    expect(gateway.refund).toHaveBeenCalledTimes(6);
    expect(refund).toMatchObject({ state: 'FAILED', nextRetryAt: null });
    expect(order.paymentState).toBe('PAID');
  });

  it('Alt-10: running out of retries sends NT-UC33-11 and writes the history once', async () => {
    const { service, refund, notices, events } = setup([]);
    let now = Date.now();
    for (let i = 0; i <= REFUND_RETRY_DELAYS_MS.length + 1; i += 1) {
      await service.processDue(new Date(now));
      now += 7 * 60 * 60 * 1000;
    }
    expect(refund.state).toBe('FAILED');
    expect(notices).toEqual(['NT-UC33-11']);
    expect(events).toEqual(['REFUND_FAILED']);
  });

  it('BR-11: a permanent gateway error stops at once as FAILED', async () => {
    const { service, refund, order, notices, gateway } = setup([
      { state: 'FAILED', error: 'not paid', permanent: true },
    ]);
    await service.processDue();
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(refund).toMatchObject({ state: 'FAILED', retryCount: 0 });
    expect(order.paymentState).toBe('PAID');
    expect(notices).toEqual(['NT-UC33-11']);
  });

  it('BR-11: a refund sent before is looked up first and never sent twice', async () => {
    const { service, refund, order, gateway } = setup([], true, 'SUCCEEDED');
    refund.providerRef = '261216_2553_123';
    expect(await service.processDue()).toBe(1);
    expect(gateway.queryRefund).toHaveBeenCalledWith('261216_2553_123');
    expect(gateway.refund).not.toHaveBeenCalled();
    expect(order.paymentState).toBe('REFUNDED');
  });

  it('BR-11: still processing at the gateway waits for the next slot without resending', async () => {
    const { service, refund, gateway } = setup([], true, 'PENDING');
    refund.providerRef = '261216_2553_123';
    await service.processDue();
    expect(gateway.refund).not.toHaveBeenCalled();
    expect(refund).toMatchObject({ state: 'PENDING', retryCount: 1 });
  });

  it('BR-11: a refund the gateway reports as failed is sent again with the same key', async () => {
    const { service, refund, gateway } = setup([{ state: 'SUCCEEDED' }], true, 'FAILED');
    refund.providerRef = '261216_2553_123';
    expect(await service.processDue()).toBe(1);
    expect(gateway.refund).toHaveBeenCalledWith(
      expect.objectContaining({ idempotencyKey: 'a1:SHOP_REJECTED' }),
    );
  });

  it('a refund the gateway is still processing keeps being polled, never FAILED', async () => {
    const { service, refund, gateway } = setup([], true, 'PENDING');
    refund.providerRef = '261216_2553_123';
    let now = Date.now();
    for (let i = 0; i < 10; i += 1) {
      await service.processDue(new Date(now));
      now += 7 * 60 * 60 * 1000;
    }
    expect(gateway.refund).not.toHaveBeenCalled();
    expect(refund).toMatchObject({ state: 'PENDING', retryCount: 5 });
  });

  it('a second payment of a live order goes back but the order stays PAID', async () => {
    const { service, order, notices } = setup([{ state: 'SUCCEEDED' }]);
    order.state = 'PENDING_CONFIRM';
    await service.processDue();
    expect(order.paymentState).toBe('PAID');
    expect(notices).toContain('NT-UC33-08');
  });
});
