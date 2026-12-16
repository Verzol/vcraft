import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IPaymentGateway, RefundResult } from '../payment/payment-gateway.interface';
import { REFUND_RETRY_DELAYS_MS, RefundService } from './refund.service';

/** One refund of a paid order in memory. */
function setup(results: RefundResult[], notified = true) {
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
    order: {
      update: jest.fn(({ data }) => {
        Object.assign(order, data);
        return Promise.resolve(order);
      }),
    },
    orderEvent: { create: jest.fn(() => Promise.resolve({})) },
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
  } as unknown as IPaymentGateway;
  const service = new RefundService(
    prisma as unknown as PrismaService,
    outbox as unknown as OutboxService,
    gateway,
  );
  return { service, refund, order, notices, gateway, db };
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
});
