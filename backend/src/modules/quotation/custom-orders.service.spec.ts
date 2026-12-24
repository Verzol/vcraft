import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OrderPaymentService } from '../order/order-payment.service';
import { CustomOrdersService } from './custom-orders.service';

const buyer = { id: 'buyer', accountType: 'BUYER', shopId: null } as AuthenticatedUser;
const seller = { id: 'seller', accountType: 'ARTISAN', shopId: 'shop' } as AuthenticatedUser;
const admin = { ...buyer, accountType: 'ADMIN' } as AuthenticatedUser;
const day = 86400000;
const input = { quoteId: 'quote', revision: 2 };
const key = 'accept-key';
const error = (code: string) => expect.objectContaining({ code });

function setup() {
  const shop = { name: 'Mây', ownerId: seller.id, address: 'Phú Vinh', status: 'PAUSED' };
  const invitations = [
    { id: 'invitation', shopId: 'shop', shop },
    { id: 'loser', shopId: 'shop-2', shop: { ownerId: 'other-seller' } },
    { id: 'declined', shopId: 'shop-3', shop: { ownerId: 'declined-seller' } },
  ];
  const rfq = {
    id: 'rfq',
    buyerId: buyer.id,
    status: 'RECEIVING_QUOTES',
    source: 'DIRECT_SHOP',
    code: 'YC-2026-0001',
    specifications: 'Mẫu tre',
    quantity: 500,
    unit: 'chiếc',
    deadline: new Date(Date.now() - day),
    deliveryMethod: 'PICKUP',
    createdAt: new Date(),
    firstSentAt: new Date(),
    desiredDate: null,
    invitations,
    sampleProductSnapshot: { name: 'Rổ', thumbnailUrl: '/img' },
    buyer: { fullName: 'Buyer', phone: null },
  };
  const quote = {
    id: input.quoteId,
    revision: input.revision,
    status: 'VALID',
    invitationId: 'invitation',
    unitPrice: 85000n,
    shippingFee: 0n,
    depositPercent: 0,
    depositDeadlineDays: null as number | null,
    validUntil: new Date(Date.now() + day),
    leadTime: 5,
    createdAt: new Date(),
    invitation: {
      ...invitations[0],
      rfqId: rfq.id,
      quotes: [{ id: input.quoteId, revision: input.revision }],
    },
  };
  const order = {
    id: 'order',
    code: 'DR-2026-0001',
    kind: 'CUSTOM',
    buyerId: buyer.id,
    shopId: seller.shopId,
    shop,
    rfqId: rfq.id,
    quoteId: quote.id,
    quote,
    rfq,
    amount: 42500000n,
    depositDue: 0n,
    depositDueAt: null,
    deliveryMethod: 'PICKUP',
    paymentState: 'UNPAID',
    state: 'PENDING_PRODUCTION',
    deliveredAt: null as Date | null,
    balanceCollectedAt: null as Date | null,
    events: [],
    cancelRequests: [],
    paymentAttempts: [],
    lines: [] as unknown[],
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    rfq: { findFirst: jest.fn().mockResolvedValue(rfq), update: jest.fn() },
    quote: {
      findFirst: jest.fn().mockResolvedValue(quote),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    invitation: { updateMany: jest.fn() },
    asset: { findMany: jest.fn().mockResolvedValue([]) },
    rfqEvent: { create: jest.fn() },
    orderEvent: { create: jest.fn() },
    paymentAttempt: { create: jest.fn() },
    cancelRequest: { updateMany: jest.fn() },
    order: {
      findFirst: jest.fn().mockResolvedValue(order),
      findMany: jest.fn().mockResolvedValue([order]),
      count: jest.fn().mockResolvedValue(1),
      create: jest.fn().mockResolvedValue(order),
      update: jest.fn().mockImplementation(({ data }) => Object.assign(order, data)),
    },
  };
  const db = {
    ...tx,
    $transaction: jest.fn((work) => (typeof work === 'function' ? work(tx) : Promise.all(work))),
  };
  const outbox = { emit: jest.fn() };
  const payments = {
    startDeposit: jest.fn().mockResolvedValue('http://pay'),
    refresh: jest.fn(),
  };
  const service = new CustomOrdersService(
    db as unknown as PrismaService,
    outbox as unknown as OutboxService,
    payments as unknown as OrderPaymentService,
  );
  const accept = () => {
    tx.order.findFirst.mockResolvedValueOnce(null);
    return service.accept(buyer, rfq.id, input, key);
  };
  return { service, tx, order, quote, rfq, outbox, payments, accept };
}

describe('UC-20 acceptance', () => {
  it('locks the RFQ, freezes one custom line and notifies the winner separately from all other recipients', async () => {
    const { tx, outbox, accept } = setup();
    await expect(accept()).resolves.toMatchObject({
      orderId: 'order',
      state: 'PENDING_PRODUCTION',
      depositDue: 0,
      depositDueAt: null,
      payUrl: null,
    });
    expect(
      tx.$queryRaw.mock.calls.some(
        ([q]) => q.join(' ').includes('FROM rfqs') && q.join(' ').includes('FOR UPDATE'),
      ),
    ).toBe(true);
    const data = tx.order.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      kind: 'CUSTOM',
      amount: 42500000n,
      depositDue: 0n,
      shopId: 'shop',
      idempotencyKey: key,
      recipientSnapshot: { fullName: 'Buyer', phone: null },
    });
    expect(data.lines.create).toMatchObject({
      quantity: 500,
      unitPrice: 85000n,
      specification: 'Mẫu tre',
      productSnapshot: {
        shopName: 'Mây',
        rfq: { code: 'YC-2026-0001' },
        quote: { revision: 2, unitPrice: 85000, status: 'ACCEPTED' },
      },
    });
    expect(JSON.stringify(data.lines.create.productSnapshot)).not.toContain('other-seller');
    expect(tx.rfq.update.mock.calls[0][0].data.status).toBe('ACCEPTED');
    expect(tx.quote.update.mock.calls[0][0].data.status).toBe('ACCEPTED');
    expect(tx.quote.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: { not: 'quote' }, invitation: { rfqId: 'rfq' } },
      data: { status: 'CLOSED' },
    });
    expect(tx.invitation.updateMany.mock.calls[0][0].where).toMatchObject({
      rfqId: 'rfq',
      updateRequestStatus: 'PENDING',
    });
    expect(tx.rfqEvent.create).toHaveBeenCalledTimes(1);
    expect(tx.orderEvent.create).toHaveBeenCalledTimes(1);
    expect(tx.paymentAttempt.create).not.toHaveBeenCalled();
    expect(outbox.emit.mock.calls.every(([client]) => client === tx)).toBe(true);
    const [, winner] = outbox.emit.mock.calls[0];
    const [, others] = outbox.emit.mock.calls[1];
    expect(winner).toMatchObject({
      subjectType: 'CUSTOM_ORDER',
      subjectId: 'order',
      recipients: [{ userId: 'seller', template: 'NT-UC20-02' }],
    });
    expect(others).toMatchObject({
      subjectType: 'RFQ',
      subjectId: 'rfq',
      recipients: [
        { userId: 'other-seller', template: 'NT-UC20-03' },
        { userId: 'declined-seller', template: 'NT-UC20-03' },
      ],
    });
    expect(JSON.stringify(others)).not.toContain('DR-');
  });

  it('replays only the same buyer, RFQ, quote and revision without repeating side effects', async () => {
    const { tx, service, outbox } = setup();
    await expect(service.accept(buyer, 'rfq', input, key)).resolves.toMatchObject({
      orderId: 'order',
    });
    for (const [id, payload] of [
      ['other', input],
      ['rfq', { ...input, revision: 1 }],
      ['rfq', { ...input, quoteId: 'other' }],
    ] as const) {
      await expect(service.accept(buyer, id, payload, key)).rejects.toMatchObject({
        code: 'ERR-SYS-03',
      });
    }
    expect(tx.order.create).not.toHaveBeenCalled();
    expect(outbox.emit).not.toHaveBeenCalled();
  });

  it('rejects a missing or foreign RFQ and prevents admin intervention', async () => {
    const { service, tx, accept } = setup();
    await expect(service.accept(admin, 'rfq', input, key)).rejects.toEqual(error('ERR-UC20-05'));
    tx.rfq.findFirst.mockResolvedValue(null);
    await expect(accept()).rejects.toEqual(error('ERR-UC20-05'));
    expect(tx.rfq.findFirst.mock.calls[0][0].where).toMatchObject({ id: 'rfq', buyerId: buyer.id });
  });

  it.each(['CANCELLED', 'EXPIRED', 'ACCEPTED'])(
    'rejects a %s RFQ including a competing accept',
    async (status) => {
      const { rfq, accept, tx } = setup();
      rfq.status = status;
      await expect(accept()).rejects.toEqual(error('ERR-UC20-03'));
      expect(tx.order.create).not.toHaveBeenCalled();
    },
  );

  it('rejects a stale revision or expired quote even before the scheduler runs', async () => {
    const { quote, accept, tx } = setup();
    quote.invitation.quotes = [{ id: 'new', revision: 3 }];
    await expect(accept()).rejects.toEqual(error('ERR-UC20-02'));
    quote.invitation.quotes = [{ id: quote.id, revision: 2 }];
    quote.validUntil = new Date(Date.now() - 1);
    await expect(accept()).rejects.toEqual(error('ERR-UC20-01'));
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it.each([
    [30, 12750000n, 5],
    [50, 21250000n, 1],
  ])(
    'creates the order with a %i%% deposit, freezes its deadline and opens the gateway after commit',
    async (percent, depositDue, days) => {
      const { quote, order, accept, tx, outbox, payments } = setup();
      Object.assign(quote, { depositPercent: percent, depositDeadlineDays: days });
      tx.order.create.mockImplementation(({ data }) =>
        Promise.resolve(Object.assign(order, { ...data, id: 'order' })),
      );
      await expect(accept()).resolves.toMatchObject({
        depositDue: Number(depositDue),
        payUrl: 'http://pay',
        paymentError: null,
      });
      const data = tx.order.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ depositDue, paymentState: 'UNPAID' });
      expect(data.depositDueAt.getTime()).toBe(data.createdAt.getTime() + days * day);
      expect(payments.startDeposit).toHaveBeenCalledWith('order');
      // The winner hears at once, with the amount, before the deposit is paid (step 7).
      expect(JSON.stringify(outbox.emit.mock.calls[0][1].recipients)).toContain(
        `${Number(depositDue).toLocaleString('vi-VN')} đồng (Chưa thanh toán)`,
      );
    },
  );

  it('ERR-UC20-04: a gateway failure keeps the accepted order and reports the payment error', async () => {
    const { order, service, payments } = setup();
    Object.assign(order, { depositDue: 12750000n, depositDueAt: new Date(Date.now() + day) });
    payments.startDeposit.mockRejectedValue(new BusinessException('ERR-UC20-04', 'Lỗi', 502));
    await expect(service.accept(buyer, 'rfq', input, key)).resolves.toMatchObject({
      orderId: 'order',
      payUrl: null,
      paymentError: { code: 'ERR-UC20-04' },
    });
  });

  it('refuses to reuse a checkout key from a READY order or return its id', async () => {
    const { service, order, tx } = setup();
    order.kind = 'READY';
    await expect(service.accept(buyer, 'rfq', input, key)).rejects.toEqual(error('ERR-SYS-03'));
    expect(tx.order.findFirst.mock.calls[0][0].where).toEqual({
      buyerId: buyer.id,
      idempotencyKey: key,
    });
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it('only looks up a quote from an invitation to this RFQ', async () => {
    const { tx, accept } = setup();
    tx.quote.findFirst.mockResolvedValue(null);
    await expect(accept()).rejects.toEqual(error('ERR-UC20-05'));
    expect(tx.quote.findFirst.mock.calls[0][0].where).toEqual({
      id: input.quoteId,
      invitation: { rfqId: 'rfq' },
    });
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it('freezes the RFQ recipient and the shop’s delivery fee on a zero-deposit order', async () => {
    const { tx, rfq, quote, accept } = setup();
    const recipientSnapshot = {
      fullName: 'Tên lúc gửi',
      phone: '0987654321',
      provinceCode: '01',
      wardCode: '00004',
      provinceName: 'Thành phố Hà Nội',
      wardName: 'Phường Ba Đình',
      addressDetail: 'Số 12',
    };
    Object.assign(rfq, { deliveryMethod: 'SHOP_DELIVERY', recipientSnapshot });
    quote.shippingFee = 25000n;
    await accept();
    expect(tx.order.create.mock.calls[0][0].data).toMatchObject({
      deliveryMethod: 'SHOP_DELIVERY',
      recipientSnapshot,
      deliverySnapshot: { fee: 25000 },
      amount: 42525000n,
      depositDue: 0n,
    });
    expect(tx.paymentAttempt.create).not.toHaveBeenCalled();
  });
  it('does not turn a delivery request into a pickup or write a partial order', async () => {
    const { rfq, accept, tx } = setup();
    rfq.deliveryMethod = 'SHOP_DELIVERY';
    await expect(accept()).rejects.toEqual(error('ERR-SYS-04'));
    expect(tx.order.create).not.toHaveBeenCalled();
    expect(tx.rfq.update).not.toHaveBeenCalled();
  });

  it('pays the deposit again only for the buyer who owns the order', async () => {
    const { service, tx, payments } = setup();
    await expect(service.retryDeposit(buyer, 'order')).resolves.toEqual({ payUrl: 'http://pay' });
    expect(tx.order.findFirst.mock.calls[0][0].where).toEqual({
      id: 'order',
      buyerId: buyer.id,
      kind: 'CUSTOM',
    });
    payments.startDeposit.mockClear();
    tx.order.findFirst.mockResolvedValue(null);
    await expect(service.retryDeposit(buyer, 'order')).rejects.toEqual(error('ERR-UC20-05'));
    await expect(service.retryDeposit(admin, 'order')).rejects.toEqual(error('ERR-UC20-05'));
    expect(payments.startDeposit).not.toHaveBeenCalled();
  });

  it('asks the gateway for the result only for the owner, then returns the order', async () => {
    const { service, tx, payments } = setup();
    await expect(service.depositStatus(buyer, 'order')).resolves.toMatchObject({ id: 'order' });
    expect(payments.refresh).toHaveBeenCalledWith('order');
    payments.refresh.mockClear();
    tx.order.findFirst.mockResolvedValue(null);
    await expect(service.depositStatus(buyer, 'order')).rejects.toEqual(error('ERR-UC21-01'));
    expect(payments.refresh).not.toHaveBeenCalled();
  });

  it('never opens the gateway for a zero-deposit order', async () => {
    const { accept, payments } = setup();
    await accept();
    expect(payments.startDeposit).not.toHaveBeenCalled();
  });
});

describe('UC-21 private orders', () => {
  it('scopes seller results before counting and paginating, and excludes private fields', async () => {
    const { service, tx } = setup();
    const result = await service.list(seller, {
      role: 'seller',
      tab: 'PENDING_PRODUCTION',
      q: ' DR-2026 ',
      page: 2,
    });
    const query = tx.order.findMany.mock.calls[0][0];
    expect(query).toMatchObject({
      skip: 10,
      take: 10,
      where: { kind: 'CUSTOM', shopId: 'shop', state: 'PENDING_PRODUCTION' },
    });
    expect(tx.order.count).toHaveBeenCalledWith({ where: query.where });
    expect(result).toMatchObject({ page: 2, total: 1, limit: 10, totalPages: 1 });
    expect(result.items[0]).not.toHaveProperty('buyerId');
    expect(result.items[0]).not.toHaveProperty('recipientSnapshot');
    expect(result.items[0].amount).toBe(42500000);
  });

  it('reads the accepted snapshot, not a later live product, quote or shop name', async () => {
    const { service, accept, tx, order, quote, rfq } = setup();
    await accept();
    order.lines = [tx.order.create.mock.calls[0][0].data.lines.create];
    quote.unitPrice = 1n;
    rfq.specifications = 'Edited';
    order.shop.name = 'Renamed';
    const detail = await service.detail(seller, 'order');
    expect(detail).toMatchObject({
      role: 'seller',
      shopName: 'Mây',
      rfq: { specifications: 'Mẫu tre' },
      quote: { unitPrice: 85000, amount: 42500000 },
    });
    expect(detail).not.toHaveProperty('buyerId');
    expect(detail.rfq).not.toHaveProperty('invitations');
    expect(detail.quote).not.toHaveProperty('invitation');
  });

  it('does not distinguish missing orders from orders outside the caller scope', async () => {
    const { service, tx } = setup();
    tx.order.findFirst.mockResolvedValue(null);
    await expect(service.detail(buyer, 'order')).rejects.toEqual(error('ERR-UC21-01'));
    await expect(service.detail(admin, 'order')).rejects.toEqual(error('ERR-UC21-01'));
    await expect(service.list(buyer, { role: 'seller' })).rejects.toEqual(error('ERR-UC21-01'));
    expect(tx.order.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'order',
      kind: 'CUSTOM',
      OR: [{ buyerId: buyer.id }],
    });
  });

  it('maps storage failure to the retryable UC-21 error', async () => {
    const { service, tx } = setup();
    tx.order.findFirst.mockRejectedValue(new Error('not public'));
    await expect(service.detail(buyer, 'order')).rejects.toEqual(error('ERR-UC21-02'));
  });
});

describe('UC-22 transitions', () => {
  it('records pickup delivery before collection and accepts the off-platform balance after completion', async () => {
    const { service, tx, outbox, order } = setup();
    await service.transition(seller, 'order', { state: 'IN_PRODUCTION' });
    expect(outbox.emit).not.toHaveBeenCalled();
    await service.transition(seller, 'order', { state: 'DELIVERED', balanceCollected: false });
    expect(order).toMatchObject({
      state: 'DELIVERED',
      paymentState: 'UNPAID',
      deliveredAt: expect.any(Date),
    });
    await service.transition(buyer, 'order', { state: 'COMPLETED' });
    await service.collectBalance(seller, 'order');
    expect(order).toMatchObject({
      state: 'COMPLETED',
      paymentState: 'PAID',
      balanceCollectedAt: expect.any(Date),
    });
    expect(tx.orderEvent.create.mock.calls.map(([{ data }]) => data.actorId)).toEqual([
      'seller',
      'seller',
      'buyer',
      'seller',
    ]);
    expect(outbox.emit.mock.calls.map(([, event]) => event.recipients[0].template)).toEqual([
      'NT-UC22-02',
      'NT-UC22-03',
    ]);
    await expect(service.collectBalance(seller, 'order')).rejects.toEqual(error('ERR-UC22-03'));
    expect(tx.paymentAttempt.create).not.toHaveBeenCalled();
  });

  it('records shipping note and delivery with explicit cash collection', async () => {
    const { service, outbox, order } = setup();
    Object.assign(order, {
      deliveryMethod: 'SHOP_DELIVERY',
      depositDue: 12750000n,
      paymentState: 'DEPOSIT_PAID',
    });
    await service.transition(seller, 'order', { state: 'IN_PRODUCTION' });
    await service.transition(seller, 'order', {
      state: 'SHIPPING',
      shippingNote: 'Giao buổi sáng',
    });
    expect(outbox.emit.mock.calls[0][1].recipients).toMatchObject([
      { template: 'NT-UC22-01', userId: 'buyer', body: expect.stringContaining('Giao buổi sáng') },
    ]);
    await service.transition(seller, 'order', { state: 'DELIVERED', balanceCollected: true });
    expect(order).toMatchObject({
      state: 'DELIVERED',
      paymentState: 'PAID',
      shippingNote: 'Giao buổi sáng',
      balanceCollectedAt: expect.any(Date),
    });
  });

  it('forbids other shops, admins and buyer/seller role reversal', async () => {
    const { service, tx } = setup();
    for (const user of [buyer, { ...seller, id: 'other', shopId: 'other' }, admin]) {
      await expect(service.transition(user, 'order', { state: 'IN_PRODUCTION' })).rejects.toEqual(
        error('ERR-UC22-04'),
      );
    }
    await expect(service.transition(seller, 'order', { state: 'COMPLETED' })).rejects.toEqual(
      error('ERR-UC22-04'),
    );
    await expect(service.collectBalance(buyer, 'order')).rejects.toEqual(error('ERR-UC22-04'));
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it('rechecks delivery age under lock and completes exactly once, notifying both parties as system', async () => {
    const { service, tx, outbox, order } = setup();
    const now = new Date();
    order.state = 'DELIVERED';
    order.deliveredAt = new Date(now.getTime() - day * 7 + 1);
    expect(await service.autoComplete(now)).toBe(0);
    order.deliveredAt = new Date(now.getTime() - day * 7);
    expect(await service.autoComplete(now)).toBe(1);
    expect(await service.autoComplete(now)).toBe(0);
    expect(tx.order.findMany.mock.calls[0][0].where).toMatchObject({
      kind: 'CUSTOM',
      state: 'DELIVERED',
      deliveredAt: { lte: order.deliveredAt },
    });
    expect(tx.orderEvent.create).toHaveBeenCalledTimes(1);
    expect(tx.orderEvent.create.mock.calls[0][0].data).toMatchObject({
      actorId: null,
      fromState: 'DELIVERED',
      toState: 'COMPLETED',
    });
    expect(outbox.emit).toHaveBeenCalledTimes(1);
    expect(outbox.emit.mock.calls[0][1]).toMatchObject({
      actorId: null,
      recipients: [
        { template: 'NT-UC22-04', area: 'BUYER' },
        { template: 'NT-UC22-04', area: 'SELLER' },
      ],
    });
  });
});

describe('UC-33 on custom order pages', () => {
  it.each([
    ['SHIPPING', 'SHOP_DELIVERY', 1],
    ['DELIVERED', 'PICKUP', 1],
    ['IN_PRODUCTION', 'PICKUP', 0],
  ] as const)(
    'Alt-12: moving to %s (%s) closes a pending cancel request %i time(s)',
    async (state, deliveryMethod, times) => {
      const { service, tx, order } = setup();
      Object.assign(order, {
        deliveryMethod,
        state: state === 'IN_PRODUCTION' ? 'PENDING_PRODUCTION' : 'IN_PRODUCTION',
      });
      await service.transition(seller, 'order', {
        state,
        ...(state === 'DELIVERED' ? { balanceCollected: false } : {}),
      });
      expect(tx.cancelRequest.updateMany).toHaveBeenCalledTimes(times);
    },
  );
});
