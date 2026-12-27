import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IPaymentGateway, ProviderPaymentStatus } from '../payment/payment-gateway.interface';
import { vnDatePrefix } from '../payment/zalopay-payment.gateway';
import { OrderPaymentService } from './order-payment.service';
import { RefundService } from './refund.service';

interface Attempt {
  id: string;
  orderId: string;
  reference: string;
  amount: bigint;
  status: string;
  createdAt: Date;
  purpose?: string;
}

/** In-memory order + attempts, enough for the payment state machine. */
function setup(
  orderPatch: Record<string, unknown> = {},
  gatewayStatus: ProviderPaymentStatus = 'PENDING',
) {
  const order: Record<string, unknown> = {
    id: 'o1',
    buyerId: 'b1',
    code: 'MH-2026-0001',
    kind: 'READY',
    state: 'PENDING_PAYMENT',
    paymentState: 'UNPAID',
    amount: 450000n,
    paymentDueAt: new Date(Date.now() + 10 * 60000),
    deliverySnapshot: { method: 'PICKUP', fee: 0, shopAddress: 'Phú Vinh' },
    recipientSnapshot: { fullName: 'A', phone: '0912345678' },
    lines: [
      {
        id: 'l1',
        productId: 'p1',
        quantity: 2,
        restockedQty: 0,
        unitPrice: 225000n,
        productSnapshot: { name: 'Giỏ', slug: 'gio', image: null },
      },
    ],
    shop: { id: 's1', name: 'Xưởng', slug: 'xuong', address: 'Phú Vinh', ownerId: 'artisan' },
    events: [],
    createdAt: new Date(),
    ...orderPatch,
  };
  const attempts: Attempt[] = [
    {
      id: 'a1',
      orderId: 'o1',
      reference: 'MH-2026-0001-1',
      amount: 450000n,
      status: 'PENDING',
      createdAt: new Date(),
    },
  ];
  const stock = { p1: 5 };
  const emitted: string[] = [];
  const matches = (
    a: Attempt,
    where: { id?: string; orderId?: string; status?: { in: string[] } },
  ) =>
    (!where.id || a.id === where.id) &&
    (!where.orderId || a.orderId === where.orderId) &&
    (!where.status || where.status.in.includes(a.status));
  const view = () => ({ ...order, paymentAttempts: [...attempts].reverse().slice(0, 1) });
  const db = {
    $queryRaw: jest.fn(() => Promise.resolve([])),
    order: {
      findFirst: jest.fn(() => Promise.resolve(view())),
      findMany: jest.fn(() =>
        Promise.resolve(
          order.state === 'PENDING_PAYMENT' ||
            (order.state === 'PENDING_PRODUCTION' && order.paymentState === 'UNPAID')
            ? [{ id: 'o1', paymentDueAt: order.paymentDueAt, depositDueAt: order.depositDueAt }]
            : [],
        ),
      ),
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({ ...view(), _count: { paymentAttempts: attempts.length } }),
      ),
      update: jest.fn(({ data }) => {
        Object.assign(order, data);
        return Promise.resolve(order);
      }),
      updateMany: jest.fn(({ where, data }) => {
        if (
          order.state !== where.state ||
          (where.paymentState && order.paymentState !== where.paymentState)
        )
          return Promise.resolve({ count: 0 });
        Object.assign(order, data);
        return Promise.resolve({ count: 1 });
      }),
    },
    paymentAttempt: {
      findUnique: jest.fn(({ where }) =>
        Promise.resolve(attempts.find((a) => a.reference === where.reference) ?? null),
      ),
      findMany: jest.fn(({ where }) => Promise.resolve(attempts.filter((a) => matches(a, where)))),
      create: jest.fn(({ data }) => {
        const a = {
          id: `a${attempts.length + 1}`,
          status: 'INITIATED',
          createdAt: new Date(),
          ...data,
        };
        attempts.push(a);
        return Promise.resolve(a);
      }),
      update: jest.fn(({ where, data }) => {
        Object.assign(
          attempts.find((a) => a.id === where.id)!,
          data,
        );
        return Promise.resolve({});
      }),
      updateMany: jest.fn(({ where, data }) => {
        const hit = attempts.filter((a) => matches(a, where));
        hit.forEach((a) => Object.assign(a, data));
        return Promise.resolve({ count: hit.length });
      }),
    },
    product: {
      update: jest.fn(({ where, data }) => {
        stock[where.id as 'p1'] += data.availableQty.increment;
        return Promise.resolve({});
      }),
    },
    orderLine: {
      findMany: jest.fn(() => Promise.resolve(order.lines)),
      update: jest.fn(() => Promise.resolve({})),
    },
    orderEvent: { create: jest.fn(() => Promise.resolve({})) },
  };
  // One transaction at a time, like the order row lock.
  let last: Promise<unknown> = Promise.resolve();
  const prisma = {
    ...db,
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => {
      const run = last.then(() => fn(db));
      last = run.catch(() => undefined);
      return run;
    }),
  };
  const outbox = {
    emit: jest.fn((_tx, input: { recipients: { template: string }[] }) => {
      emitted.push(...input.recipients.map((r) => r.template));
      return Promise.resolve();
    }),
  };
  const refunds = { queue: jest.fn(() => Promise.resolve(null)) };
  const gateway: IPaymentGateway = {
    provider: 'mock',
    createPayment: jest.fn(() => Promise.resolve({ payUrl: 'http://pay' })),
    parseWebhook: jest.fn(),
    queryStatus: jest.fn(() => Promise.resolve(gatewayStatus)),
    refund: jest.fn(),
    queryRefund: jest.fn(),
  };
  const service = new OrderPaymentService(
    prisma as unknown as PrismaService,
    outbox as unknown as OutboxService,
    refunds as unknown as RefundService,
    gateway,
  );
  return { service, order, attempts, stock, emitted, gateway, refunds, db };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { code?: string }) => e.code,
  );

describe('OrderPaymentService (UC-31 online payment)', () => {
  it('TC-31.6: a verified success moves the order to PENDING_CONFIRM, paid, and notifies both sides', async () => {
    const { service, order, attempts, emitted } = setup();
    await service.apply('MH-2026-0001-1', 'SUCCEEDED', 450000n);
    expect(order).toMatchObject({ state: 'PENDING_CONFIRM', paymentState: 'PAID' });
    expect(order.confirmDueAt).toBeInstanceOf(Date);
    expect(attempts[0].status).toBe('SUCCEEDED');
    expect(emitted).toEqual(['NT-UC31-02', 'NT-UC31-01']);
  });

  it('BR-7: a success with a different amount is ignored', async () => {
    const { service, order } = setup();
    await service.apply('MH-2026-0001-1', 'SUCCEEDED', 1n);
    expect(order.state).toBe('PENDING_PAYMENT');
  });

  it('a repeated webhook does not notify twice', async () => {
    const { service, emitted } = setup();
    await service.apply('MH-2026-0001-1', 'SUCCEEDED', 450000n);
    await service.apply('MH-2026-0001-1', 'SUCCEEDED', 450000n);
    expect(emitted).toHaveLength(2);
  });

  it('TC-31.7: failure keeps the order waiting; retry opens a new transaction with the same deadline', async () => {
    const { service, order, attempts } = setup();
    const due = order.paymentDueAt;
    await service.apply('MH-2026-0001-1', 'FAILED', 450000n);
    expect(order.state).toBe('PENDING_PAYMENT');
    const res = await service.retry('b1', 'o1');
    expect(res.payUrl).toBe('http://pay');
    expect(attempts.map((a) => [a.reference, a.status])).toEqual([
      ['MH-2026-0001-1', 'FAILED'],
      [`${vnDatePrefix()}2026000102`, 'PENDING'],
    ]);
    expect(order.paymentDueAt).toBe(due);
  });

  it('Alt-03 step 2: retry asks the gateway first and does not charge twice', async () => {
    const { service, order, attempts } = setup({}, 'SUCCEEDED');
    const res = await service.retry('b1', 'o1');
    expect(res.payUrl).toBeNull();
    expect(order.paymentState).toBe('PAID');
    expect(attempts).toHaveLength(1);
  });

  it.each([
    ['paid', { state: 'PENDING_CONFIRM', paymentState: 'PAID' }],
    ['cancelled', { state: 'CANCELLED' }],
    ['past the deadline', { paymentDueAt: new Date(Date.now() - 1000) }],
  ])('ERR-UC31-09: cannot retry an order that is %s', async (_l, patch) => {
    const { service } = setup(patch);
    expect(await codeOf(service.retry('b1', 'o1'))).toBe('ERR-UC31-09');
  });

  it('two retries at the same time both get a pay URL, each with its own reference', async () => {
    const { service, attempts, db } = setup();
    const results = await Promise.all([service.retry('b1', 'o1'), service.retry('b1', 'o1')]);
    expect(results.map((r) => r.payUrl)).toEqual(['http://pay', 'http://pay']);
    expect(attempts.slice(1).map((a) => a.reference)).toEqual([
      `${vnDatePrefix()}2026000102`,
      `${vnDatePrefix()}2026000103`,
    ]);
    expect(db.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('opens nothing when the order was paid or cancelled before the lock', async () => {
    const paid = setup({ state: 'PENDING_CONFIRM', paymentState: 'PAID' });
    expect(await paid.service.startPayment('o1')).toBeNull();
    const cancelled = setup({ state: 'CANCELLED' });
    expect(await codeOf(cancelled.service.startPayment('o1'))).toBe('ERR-UC31-09');
    for (const env of [paid, cancelled]) {
      expect(env.attempts).toHaveLength(1);
      expect(env.gateway.createPayment).not.toHaveBeenCalled();
    }
  });

  it('ERR-UC31-06: gateway down keeps the order waiting and records the failed attempt', async () => {
    const { service, gateway, attempts, order } = setup();
    (gateway.createPayment as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    expect(await codeOf(service.startPayment('o1'))).toBe('ERR-UC31-06');
    expect(attempts.at(-1)!.status).toBe('FAILED');
    expect(order.state).toBe('PENDING_PAYMENT');
  });

  it('TC-31.8: past 15 minutes the order is cancelled, stock returned, NT-UC31-03 sent', async () => {
    const { service, order, stock, attempts, emitted } = setup({
      paymentDueAt: new Date(Date.now() - 1000),
    });
    expect(await service.expireOverdue()).toBe(1);
    expect(order.state).toBe('CANCELLED');
    expect(stock.p1).toBe(7);
    expect(attempts[0].status).toBe('EXPIRED');
    expect(emitted).toEqual(['NT-UC31-03']);
    expect(await service.expireOverdue()).toBe(0);
  });

  it('BR-7: before expiring, a success reported by the gateway still counts', async () => {
    const { service, order } = setup({ paymentDueAt: new Date(Date.now() - 1000) }, 'SUCCEEDED');
    expect(await service.expireOverdue()).toBe(0);
    expect(order).toMatchObject({ state: 'PENDING_CONFIRM', paymentState: 'PAID' });
  });

  it('TC-31.9: a payment arriving after expiry is recorded but the order stays cancelled', async () => {
    const { service, order, attempts, refunds } = setup({
      paymentDueAt: new Date(Date.now() - 1000),
    });
    await service.expireOverdue();
    await service.apply('MH-2026-0001-1', 'SUCCEEDED', 450000n);
    expect(order.state).toBe('CANCELLED');
    expect(attempts[0].status).toBe('SUCCEEDED');
    // UC-33 Alt-09: the money is on record until the refund goes through, and only this payment goes back.
    expect(order.paymentState).toBe('PAID');
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'LATE_PAYMENT', 'a1');
  });

  it('webhooks for another provider are refused', async () => {
    const { service } = setup();
    expect(await codeOf(service.handleWebhook('zalopay', {}, {}))).toBe('ERR-SYS-06');
  });
});

describe('OrderPaymentService deposits of custom orders (UC-20 step 8-9, UC-33 Alt-20)', () => {
  const HOUR = 3600000;

  function custom(patch: Record<string, unknown> = {}, gatewayStatus?: ProviderPaymentStatus) {
    const env = setup(
      {
        code: 'DR-2026-0001',
        kind: 'CUSTOM',
        state: 'PENDING_PRODUCTION',
        amount: 42500000n,
        depositDue: 12750000n,
        depositDueAt: new Date(Date.now() + HOUR),
        paymentDueAt: null,
        ...patch,
      },
      gatewayStatus,
    );
    env.attempts.length = 0;
    return env;
  }

  /** An order whose first deposit transaction is open at the gateway. */
  async function opened(
    patch: Record<string, unknown> = {},
    gatewayStatus?: ProviderPaymentStatus,
  ) {
    const env = custom({}, gatewayStatus);
    await env.service.startDeposit('o1');
    Object.assign(env.order, patch);
    return { ...env, reference: env.attempts[0].reference };
  }

  it('collects only the deposit, until the deposit deadline, and returns to the custom order', async () => {
    const { service, attempts, gateway, order } = custom();
    expect(await service.startDeposit('o1')).toBe('http://pay');
    expect(attempts).toEqual([
      expect.objectContaining({
        purpose: 'DEPOSIT',
        amount: 12750000n,
        expiresAt: order.depositDueAt,
        status: 'PENDING',
      }),
    ]);
    expect(gateway.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 12750000n,
        returnUrl: '/custom-orders/o1?deposit=return',
      }),
    );
  });

  it('two deposit retries at the same time both get a pay URL, each with its own reference', async () => {
    const { service, attempts } = custom();
    const urls = await Promise.all([service.startDeposit('o1'), service.startDeposit('o1')]);
    expect(urls).toEqual(['http://pay', 'http://pay']);
    expect(attempts.map((a) => a.reference)).toEqual([
      `${vnDatePrefix()}92026000101`,
      `${vnDatePrefix()}92026000102`,
    ]);
  });

  it('never shares a reference with the ready order of the same number', async () => {
    const dr = custom();
    await dr.service.startDeposit('o1');
    const mh = setup();
    mh.attempts.length = 0;
    await mh.service.startPayment('o1');
    expect(mh.attempts[0].reference).toBe(`${vnDatePrefix()}2026000101`);
    expect(dr.attempts[0].reference).toBe(`${vnDatePrefix()}92026000101`);
  });

  it.each([
    ['past the deadline', { depositDueAt: new Date(Date.now() - 1000) }],
    ['cancelled', { state: 'CANCELLED' }],
    ['already in production', { state: 'IN_PRODUCTION', paymentState: 'DEPOSIT_PAID' }],
    ['without a deposit', { depositDue: 0n, depositDueAt: null }],
    ['a ready order', { kind: 'READY', state: 'PENDING_PAYMENT' }],
  ])('ERR-UC20-07: no deposit transaction for an order that is %s', async (_l, patch) => {
    const { service, attempts } = custom(patch);
    expect(await codeOf(service.startDeposit('o1'))).toBe('ERR-UC20-07');
    expect(attempts).toHaveLength(0);
  });

  it('ERR-UC20-04: gateway down keeps the order waiting for its deposit', async () => {
    const { service, gateway, attempts, order } = custom();
    (gateway.createPayment as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    expect(await codeOf(service.startDeposit('o1'))).toBe('ERR-UC20-04');
    expect(attempts[0].status).toBe('FAILED');
    expect(order).toMatchObject({ state: 'PENDING_PRODUCTION', paymentState: 'UNPAID' });
  });

  it('TC-20.3: a paid deposit keeps the order state and tells the workshop once', async () => {
    const { service, order, emitted, reference } = await opened();
    await service.apply(reference, 'SUCCEEDED', 12750000n);
    await service.apply(reference, 'SUCCEEDED', 12750000n);
    expect(order).toMatchObject({ state: 'PENDING_PRODUCTION', paymentState: 'DEPOSIT_PAID' });
    expect(emitted).toEqual(['NT-UC20-05']);
  });

  it('ignores a success for another amount, even the full order amount', async () => {
    const { service, order, emitted, reference } = await opened();
    await service.apply(reference, 'SUCCEEDED', 42500000n);
    expect(order.paymentState).toBe('UNPAID');
    expect(emitted).toEqual([]);
  });

  it('a failed deposit can be paid again without moving the deadline', async () => {
    const { service, order, attempts, reference } = await opened();
    const due = order.depositDueAt;
    await service.apply(reference, 'FAILED', 12750000n);
    expect(await service.startDeposit('o1')).toBe('http://pay');
    expect(attempts.map((a) => a.status)).toEqual(['FAILED', 'PENDING']);
    expect(order.depositDueAt).toBe(due);
  });

  it('paying again asks the gateway first and does not charge twice', async () => {
    const { service, order, attempts } = await opened({}, 'SUCCEEDED');
    expect(await service.startDeposit('o1')).toBeNull();
    expect(order.paymentState).toBe('DEPOSIT_PAID');
    expect(attempts).toHaveLength(1);
  });

  it('Alt-20: an unpaid deposit past its deadline cancels the order and tells both sides once', async () => {
    const { service, order, attempts, emitted, stock } = await opened({
      depositDueAt: new Date(Date.now() - 1000),
    });
    expect(await service.expireDeposits()).toBe(1);
    expect(await service.expireDeposits()).toBe(0);
    expect(order.state).toBe('CANCELLED');
    expect(attempts[0].status).toBe('EXPIRED');
    expect(emitted).toEqual(['NT-UC33-10', 'NT-UC33-10']);
    // Custom orders never held stock of the sample product.
    expect(stock.p1).toBe(5);
  });

  it('Alt-20: an order still in time is left alone', async () => {
    const { service, order } = await opened();
    expect(await service.expireDeposits()).toBe(0);
    expect(order.state).toBe('PENDING_PRODUCTION');
  });

  it('BR-7: before expiring, a deposit reported by the gateway still counts', async () => {
    const { service, order } = await opened(
      { depositDueAt: new Date(Date.now() - 1000) },
      'SUCCEEDED',
    );
    expect(await service.expireDeposits()).toBe(0);
    expect(order).toMatchObject({ state: 'PENDING_PRODUCTION', paymentState: 'DEPOSIT_PAID' });
  });

  it('Alt-09: a deposit arriving after the order was cancelled is recorded and refunded', async () => {
    const { service, order, refunds, emitted, reference } = await opened({
      depositDueAt: new Date(Date.now() - 1000),
    });
    await service.expireDeposits();
    await service.apply(reference, 'SUCCEEDED', 12750000n);
    expect(order).toMatchObject({ state: 'CANCELLED', paymentState: 'DEPOSIT_PAID' });
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'LATE_PAYMENT', 'a1');
    expect(emitted).not.toContain('NT-UC20-05');
  });
});
