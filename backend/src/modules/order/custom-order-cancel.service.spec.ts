import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CustomOrderCancelService } from './custom-order-cancel.service';
import { CancelOrderDto, CancelRequestDto } from './dto/order.dto';
import { customCancelView } from './order-cancel-rules';
import { OrderPaymentService } from './order-payment.service';
import { RefundService } from './refund.service';

const user = (id: string, accountType: string, shopId: string | null) =>
  ({ id, accountType, shopId }) as unknown as AuthenticatedUser;
const buyer = user('b1', 'BUYER', null);
const artisan = user('u-shop', 'ARTISAN', 's1');
const otherBuyer = user('b2', 'BUYER', null);
const otherArtisan = user('u-shop2', 'ARTISAN', 's2');
const admin = user('adm', 'ADMIN', 's1');

const REASON = 'Hết nguyên liệu mây loại 1.';

interface Request {
  id: string;
  orderId: string;
  state: string;
  reason: string;
  depositHandling?: string | null;
  decisionReason?: string;
  resolvedBy?: string;
}

/** One custom order with a paid 30% deposit in memory, optionally with a pending cancel request. */
function setup(patch: Record<string, unknown> = {}, pending = false) {
  const order: Record<string, unknown> = {
    id: 'o1',
    code: 'DR-2026-0001',
    kind: 'CUSTOM',
    state: 'IN_PRODUCTION',
    paymentState: 'DEPOSIT_PAID',
    buyerId: 'b1',
    shopId: 's1',
    shop: { ownerId: 'u-shop' },
    ...patch,
  };
  const requests: Request[] = pending
    ? [{ id: 'r1', orderId: 'o1', state: 'PENDING_SHOP', reason: 'Tôi không cần nữa' }]
    : [];
  const attempts = [{ status: 'PENDING' }];
  const events: { action: string; toState: string; reason?: string; occurredAt?: Date }[] = [];
  const notices: { template: string; userId: string; body: string }[] = [];
  const find = (where: { id?: string; state?: string }) =>
    requests.filter(
      (r) => (!where.id || r.id === where.id) && (!where.state || r.state === where.state),
    );
  const db = {
    $queryRaw: jest.fn(() => Promise.resolve([])),
    order: {
      findFirst: jest.fn(({ where }) =>
        Promise.resolve(
          where.OR.some(
            (c: { buyerId?: string; shopId?: string }) =>
              c.buyerId === order.buyerId || c.shopId === order.shopId,
          )
            ? order
            : null,
        ),
      ),
      findUniqueOrThrow: jest.fn(() => Promise.resolve({ ...order })),
      update: jest.fn(({ data }) => Promise.resolve(Object.assign(order, data))),
    },
    cancelRequest: {
      findFirst: jest.fn(({ where }) => Promise.resolve(find(where)[0] ?? null)),
      create: jest.fn(({ data }) => {
        const request = { id: `r${requests.length + 1}`, state: 'PENDING_SHOP', ...data };
        requests.push(request);
        return Promise.resolve(request);
      }),
      updateMany: jest.fn(({ where, data }) => {
        const hit = find(where);
        hit.forEach((r) => Object.assign(r, data));
        return Promise.resolve({ count: hit.length });
      }),
    },
    paymentAttempt: {
      updateMany: jest.fn(({ data }) => {
        attempts.forEach((a) => Object.assign(a, data));
        return Promise.resolve({ count: attempts.length });
      }),
    },
    orderEvent: { create: jest.fn(({ data }) => (events.push(data), Promise.resolve({}))) },
  };
  const prisma = { ...db, $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(db)) };
  const outbox = {
    emit: jest.fn((_tx, input: { recipients: typeof notices }) => {
      notices.push(...input.recipients);
      return Promise.resolve();
    }),
  };
  const refunds = { queue: jest.fn(() => Promise.resolve(null)) };
  const payments = { refresh: jest.fn((): Promise<void> => Promise.resolve()) };
  const service = new CustomOrderCancelService(
    prisma as unknown as PrismaService,
    outbox as unknown as OutboxService,
    refunds as unknown as RefundService,
    payments as unknown as OrderPaymentService,
  );
  return { service, order, requests, attempts, events, notices, refunds, payments };
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    return ((err as BusinessException).getResponse() as { code: string }).code;
  }
  return 'ok';
}

const ask = (reason?: unknown) => ({ reason }) as CancelRequestDto;

describe('CustomOrderCancelService: direct cancel (UC-33 Alt-03, Alt-07)', () => {
  it('AC-11: buyer cancels before production; the paid deposit goes back in full', async () => {
    const { service, order, attempts, refunds, notices, events } = setup({
      state: 'PENDING_PRODUCTION',
    });
    await service.cancel(buyer, 'o1', 'buyer', {
      fromState: 'PENDING_PRODUCTION',
    } as CancelOrderDto);
    expect(order.state).toBe('CANCELLED');
    expect(attempts[0].status).toBe('EXPIRED');
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'BUYER_CANCELLED');
    expect(events.map((e) => e.action)).toEqual(['BUYER_CANCEL']);
    expect(notices).toEqual([
      expect.objectContaining({
        template: 'NT-UC33-07',
        userId: 'u-shop',
        body: 'Đơn đặt riêng DR-2026-0001 đã bị người mua hủy. Khoản cọc sẽ được hoàn lại.',
      }),
    ]);
  });

  it('AC-12: the workshop cancels an order without a deposit; nothing to refund', async () => {
    const { service, refunds, notices } = setup({
      state: 'PENDING_PRODUCTION',
      paymentState: 'UNPAID',
    });
    await service.cancel(artisan, 'o1', 'seller', { reason: REASON } as CancelOrderDto);
    expect(refunds.queue).not.toHaveBeenCalled();
    expect(notices[0]).toMatchObject({
      userId: 'b1',
      body: 'Đơn đặt riêng DR-2026-0001 đã bị xưởng hủy. Lý do: Hết nguyên liệu mây loại 1.',
    });
  });

  it('a deposit the gateway reports just before the cancel is refunded too', async () => {
    const { service, order, payments, refunds } = setup({
      state: 'PENDING_PRODUCTION',
      paymentState: 'UNPAID',
    });
    payments.refresh.mockImplementation(() => {
      order.paymentState = 'DEPOSIT_PAID';
      return Promise.resolve();
    });
    await service.cancel(buyer, 'o1', 'buyer', {} as CancelOrderDto);
    expect(refunds.queue).toHaveBeenCalled();
  });

  it('AC-18, AC-21: the workshop cancels while producing; deposit back, pending request closed', async () => {
    const { service, order, requests, refunds } = setup({}, true);
    await service.cancel(artisan, 'o1', 'seller', { reason: REASON } as CancelOrderDto);
    expect(order.state).toBe('CANCELLED');
    expect(requests[0].state).toBe('AUTO_CLOSED');
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'SHOP_CANCELLED');
  });

  it('ERR-UC33-01: the buyer cannot cancel in production, nobody from SHIPPING on', async () => {
    const { service } = setup();
    expect(await codeOf(service.cancel(buyer, 'o1', 'buyer', {} as CancelOrderDto))).toBe(
      'ERR-UC33-01',
    );
    for (const state of ['SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED']) {
      const { service: s } = setup({ state });
      const dto = { reason: REASON } as CancelOrderDto;
      expect(await codeOf(s.cancel(artisan, 'o1', 'seller', dto))).toBe('ERR-UC33-01');
    }
  });

  it('ERR-UC33-02 when production started meanwhile, ERR-UC33-03 without a workshop reason', async () => {
    const { service, order } = setup();
    expect(
      await codeOf(
        service.cancel(buyer, 'o1', 'buyer', { fromState: 'PENDING_PRODUCTION' } as CancelOrderDto),
      ),
    ).toBe('ERR-UC33-02');
    expect(await codeOf(service.cancel(artisan, 'o1', 'seller', {} as CancelOrderDto))).toBe(
      'ERR-UC33-03',
    );
    expect(order.state).toBe('IN_PRODUCTION');
  });
});

describe('CustomOrderCancelService: cancel request (UC-33 Alt-04 to Alt-06, Alt-11)', () => {
  it('AC-13: the request waits for the workshop and the order keeps being produced', async () => {
    const { service, order, requests, notices } = setup();
    await service.request(buyer, 'o1', ask('Tôi không cần nữa'));
    expect(requests).toEqual([
      expect.objectContaining({ state: 'PENDING_SHOP', reason: 'Tôi không cần nữa' }),
    ]);
    expect(order.state).toBe('IN_PRODUCTION');
    expect(notices.map((n) => [n.template, n.userId])).toEqual([['NT-UC33-03', 'u-shop']]);
  });

  it('AC-14: a second request while one is pending is refused (ERR-UC33-04)', async () => {
    const { service, requests } = setup({}, true);
    expect(await codeOf(service.request(buyer, 'o1', ask('Tôi không cần nữa')))).toBe(
      'ERR-UC33-04',
    );
    expect(requests).toHaveLength(1);
  });

  it('needs a reason, and an order that is in production', async () => {
    expect(await codeOf(setup().service.request(buyer, 'o1', ask()))).toBe('ERR-UC33-03');
    for (const state of ['PENDING_PRODUCTION', 'SHIPPING', 'CANCELLED']) {
      const { service } = setup({ state });
      expect(await codeOf(service.request(buyer, 'o1', ask('Tôi không cần nữa')))).toBe(
        'ERR-UC33-01',
      );
    }
  });

  it('AC-15: approved with the deposit kept, also when the choice is left out', async () => {
    for (const depositHandling of ['KEEP', undefined] as const) {
      const { service, order, requests, refunds, notices } = setup({}, true);
      await service.resolve(artisan, 'o1', 'r1', { decision: 'APPROVE', depositHandling });
      expect(order).toMatchObject({ state: 'CANCELLED', paymentState: 'DEPOSIT_PAID' });
      expect(requests[0]).toMatchObject({
        state: 'SHOP_APPROVED',
        depositHandling: 'KEEP',
        resolvedBy: 'u-shop',
      });
      expect(refunds.queue).not.toHaveBeenCalled();
      expect(notices[0]).toMatchObject({
        template: 'NT-UC33-05',
        userId: 'b1',
        body: 'Xưởng đồng ý hủy đơn đặt riêng DR-2026-0001. Xưởng giữ khoản cọc để bù nguyên liệu.',
      });
    }
  });

  it('AC-16, AC-29: approved with a refund; the history shows the decision, then the result', async () => {
    const { service, refunds, events, notices } = setup({}, true);
    await service.resolve(artisan, 'o1', 'r1', { decision: 'APPROVE', depositHandling: 'REFUND' });
    expect(refunds.queue).toHaveBeenCalledWith(expect.anything(), 'o1', 'REQUEST_APPROVED');
    expect(events.map((e) => [e.action, e.toState])).toEqual([
      ['CANCEL_APPROVED', 'IN_PRODUCTION'],
      ['CANCELLED', 'CANCELLED'],
    ]);
    expect(events[1].occurredAt!.getTime()).toBeGreaterThan(events[0].occurredAt!.getTime());
    expect(notices[0].body).toContain('Khoản cọc sẽ được hoàn lại.');
  });

  it('an order without a deposit has nothing to keep or refund', async () => {
    const { service, requests, refunds, notices } = setup({ paymentState: 'UNPAID' }, true);
    await service.resolve(artisan, 'o1', 'r1', { decision: 'APPROVE', depositHandling: 'REFUND' });
    expect(requests[0].depositHandling).toBeNull();
    expect(refunds.queue).not.toHaveBeenCalled();
    expect(notices[0].body).toBe('Xưởng đồng ý hủy đơn đặt riêng DR-2026-0001.');
  });

  it('AC-17: rejected with a reason; the order goes on and the buyer may ask again', async () => {
    const { service, order, requests, notices } = setup({}, true);
    expect(await codeOf(service.resolve(artisan, 'o1', 'r1', { decision: 'REJECT' }))).toBe(
      'ERR-UC33-03',
    );
    await service.resolve(artisan, 'o1', 'r1', { decision: 'REJECT', reason: 'Đã đan xong 80%.' });
    expect(order.state).toBe('IN_PRODUCTION');
    expect(requests[0]).toMatchObject({
      state: 'SHOP_REJECTED',
      decisionReason: 'Đã đan xong 80%.',
    });
    expect(notices[0].body).toBe(
      'Xưởng từ chối yêu cầu hủy đơn đặt riêng DR-2026-0001. Lý do: Đã đan xong 80%. Đơn tiếp tục được sản xuất.',
    );
    expect(await codeOf(service.request(buyer, 'o1', ask('Tôi thật sự cần hủy')))).toBe('ok');
  });

  it('AC-19: withdrawn by the buyer; a late answer from the workshop loses (ERR-UC33-02)', async () => {
    const { service, order, requests, notices } = setup({}, true);
    await service.withdraw(buyer, 'o1', 'r1');
    expect(requests[0].state).toBe('WITHDRAWN');
    expect(notices.map((n) => n.template)).toEqual(['NT-UC33-04']);
    expect(await codeOf(service.resolve(artisan, 'o1', 'r1', { decision: 'APPROVE' }))).toBe(
      'ERR-UC33-02',
    );
    expect(order.state).toBe('IN_PRODUCTION');
  });

  it('AC-24: only the buyer asks and withdraws, only the workshop answers (ERR-UC33-05)', async () => {
    const { service, requests } = setup({}, true);
    const approve = { decision: 'APPROVE' } as const;
    for (const who of [artisan, otherBuyer, otherArtisan, admin]) {
      expect(await codeOf(service.request(who, 'o1', ask('Tôi không cần nữa')))).toBe(
        'ERR-UC33-05',
      );
      expect(await codeOf(service.withdraw(who, 'o1', 'r1'))).toBe('ERR-UC33-05');
    }
    for (const who of [buyer, otherBuyer, otherArtisan, admin])
      expect(await codeOf(service.resolve(who, 'o1', 'r1', approve))).toBe('ERR-UC33-05');
    expect(await codeOf(service.resolve(artisan, 'o1', 'unknown', approve))).toBe('ERR-UC33-05');
    expect(requests[0].state).toBe('PENDING_SHOP');
  });
});

describe('customCancelView', () => {
  const request = {
    id: 'r1',
    state: 'PENDING_SHOP' as const,
    reason: 'Tôi không cần nữa',
    depositHandling: null,
    decisionReason: null,
    createdAt: new Date(),
  };
  const refund = { state: 'SUCCEEDED' as const, amount: 510000n, createdAt: new Date() };
  const view = (state: string, role: 'buyer' | 'seller', pending = false) =>
    customCancelView(
      {
        state,
        paymentState: 'DEPOSIT_PAID',
        cancelRequests: pending ? [request] : [],
        paymentAttempts: [{ refunds: [refund] }],
      },
      role,
    );

  it('offers each side only what BR-2 and BR-6 allow', () => {
    expect(view('PENDING_PRODUCTION', 'buyer')).toMatchObject({
      canCancel: true,
      canRequestCancel: false,
    });
    expect(view('IN_PRODUCTION', 'buyer')).toMatchObject({
      canCancel: false,
      canRequestCancel: true,
    });
    expect(view('IN_PRODUCTION', 'buyer', true).canRequestCancel).toBe(false);
    expect(view('IN_PRODUCTION', 'seller')).toMatchObject({
      canCancel: true,
      canRequestCancel: false,
    });
    expect(view('SHIPPING', 'seller').canCancel).toBe(false);
  });

  it('shows a refund only on a cancelled order', () => {
    expect(view('IN_PRODUCTION', 'buyer').refund).toBeNull();
    expect(view('CANCELLED', 'buyer').refund).toEqual({ state: 'SUCCEEDED', amount: 510000 });
  });
});
