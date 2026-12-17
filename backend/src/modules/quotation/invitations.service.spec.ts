import type { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { InvitationsService } from './invitations.service';
import { QuotationScheduler } from './quotation.scheduler';
import { RfqEvents } from './rfq-events';
import { DAY } from './rfq-rules';

const now = new Date('2026-12-01T16:59:59.999Z');
const past = new Date(now.getTime() - DAY);
const next = new Date(now.getTime() + DAY);
const buyer = { id: 'buyer', accountType: 'BUYER' } as AuthenticatedUser;
const seller = { id: 'owner', shopId: 'shop', accountType: 'ARTISAN' } as AuthenticatedUser;
const input = {
  unitPrice: 85000,
  shippingFee: 0,
  leadTime: 21,
  depositPercent: 30,
  validUntil: '2026-12-27',
};
const previous = {
  id: 'quote',
  revision: 1,
  validUntil: past,
  status: 'EXPIRED',
  createdAt: new Date(now.getTime() - 4 * DAY),
};
const shop = { name: 'Tre', ownerId: 'owner', status: 'ACTIVE' };

function setup() {
  const rfq = {
    id: 'rfq',
    code: 'YC-2026-0001',
    buyerId: 'buyer',
    source: 'BROADCAST_CATEGORY',
    status: 'SENT',
    firstSentAt: past,
    deadline: next,
    deliveryMethod: 'PICKUP',
    quantity: 500,
    events: [],
    extensionCount: 0,
  };
  const row = {
    id: 'invitation',
    rfqId: 'rfq',
    status: 'PENDING',
    shop: { ...shop },
    rfq,
    quotes: [] as (typeof previous)[],
    updateRequestStatus: null as string | null,
    updateDeadline: null as Date | null,
    remindedAt: null as Date | null,
  };
  const tx = {
    $queryRaw: jest.fn(),
    rfq: {
      findUnique: jest.fn().mockImplementation(() => ({ ...rfq, invitations: [row] })),
      update: jest.fn().mockImplementation(({ data }) => ({ ...rfq, ...data })),
    },
    invitation: {
      findFirst: jest.fn().mockResolvedValue(row),
      findUnique: jest.fn().mockResolvedValue(row),
      update: jest.fn().mockImplementation(({ data }) => ({ id: 'invitation', ...data })),
      count: jest.fn().mockResolvedValue(0),
    },
    quote: {
      findFirst: jest.fn().mockResolvedValue({ invitation: { id: 'invitation', rfqId: 'rfq' } }),
      update: jest.fn(),
      create: jest.fn().mockImplementation(({ data }) => ({ id: 'new', ...data })),
    },
    rfqEvent: { create: jest.fn() },
  };
  const lockRowsByIds = jest.fn();
  const db = {
    lockRowsByIds,
    $transaction: jest.fn((work) => work(tx)),
  } as unknown as PrismaService;
  const outbox = { emit: jest.fn() };
  const events = new RfqEvents(outbox as never);
  const reads = { sellerDetailIn: jest.fn().mockResolvedValue({ id: 'invitation' }) };
  const service = new InvitationsService(db, events, reads as never);
  const scheduler = new QuotationScheduler(db, events);
  const recipients = () => outbox.emit.mock.calls.flatMap(([, event]) => event.recipients);
  const templates = () => recipients().map((recipient) => recipient.template);
  const quoted = () => {
    row.status = 'QUOTED';
    row.quotes = [{ ...previous }];
    rfq.status = 'RECEIVING_QUOTES';
  };
  const updating = () => {
    quoted();
    rfq.deadline = past;
    rfq.status = 'EXPIRED';
    row.updateRequestStatus = 'PENDING';
    row.updateDeadline = next;
  };
  return {
    rfq,
    row,
    tx,
    service,
    scheduler,
    lockRowsByIds,
    outbox,
    recipients,
    templates,
    quoted,
    updating,
  };
}

beforeEach(() => {
  jest.useFakeTimers({ now });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('UC-19 sealed quotes and UC-20 update requests', () => {
  it('creates one initial quote under the RFQ lock and notifies only its buyer', async () => {
    const { service, tx, lockRowsByIds, recipients } = setup();
    await service.submit(seller, 'invitation', input);
    expect(lockRowsByIds).toHaveBeenCalledWith(tx, 'rfqs', ['rfq']);
    expect(tx.quote.create.mock.calls[0][0].data).toMatchObject({
      invitationId: 'invitation',
      revision: 1,
      unitPrice: 85000n,
      depositDeadlineDays: 3,
    });
    expect(tx.rfqEvent.create.mock.calls[0][0].data).toMatchObject({
      actorId: 'owner',
      fromState: 'SENT',
      toState: 'RECEIVING_QUOTES',
    });
    expect(recipients()).toEqual([
      expect.objectContaining({
        userId: 'buyer',
        template: 'NT-UC19-01',
        body: expect.stringContaining('42.500.000'),
      }),
    ]);
  });
  it('requires the latest revision, archives the old quote and emits a single replacement notice', async () => {
    const { service, tx, templates, quoted } = setup();
    quoted();
    await expect(service.submit(seller, 'invitation', input)).rejects.toMatchObject({
      code: 'ERR-UC19-04',
    });
    await expect(
      service.submit(seller, 'invitation', { ...input, revision: 2 }),
    ).rejects.toMatchObject({ code: 'ERR-UC19-04' });
    await service.submit(seller, 'invitation', { ...input, revision: 1 });
    expect(tx.quote.update).toHaveBeenCalledWith({
      where: { id: 'quote' },
      data: { status: 'CLOSED' },
    });
    expect(tx.quote.create.mock.calls[0][0].data.revision).toBe(2);
    expect(tx.rfqEvent.create).not.toHaveBeenCalled();
    expect(templates()).toEqual(['NT-UC19-02']);
  });
  it('rejects outsiders before reading a quote, and blocks non-artisans', async () => {
    const { service, tx, lockRowsByIds } = setup();
    tx.invitation.findFirst.mockResolvedValue(null);
    await expect(service.submit(seller, 'foreign', input)).rejects.toMatchObject({
      code: 'ERR-UC19-05',
    });
    await expect(service.submit(buyer, 'invitation', input)).rejects.toMatchObject({
      code: 'ERR-UC19-05',
    });
    expect(lockRowsByIds).not.toHaveBeenCalled();
    expect(tx.quote.create).not.toHaveBeenCalled();
  });
  it('blocks submission after the deadline or closure regardless of job lag', async () => {
    const { service, rfq, tx } = setup();
    rfq.deadline = past;
    await expect(service.submit(seller, 'invitation', input)).rejects.toMatchObject({
      code: 'ERR-UC19-02',
    });
    rfq.deadline = next;
    for (const status of ['ACCEPTED', 'EXPIRED', 'CANCELLED']) {
      rfq.status = status;
      await expect(service.submit(seller, 'invitation', input)).rejects.toMatchObject({
        code: 'ERR-UC19-02',
      });
    }
    expect(tx.quote.create).not.toHaveBeenCalled();
  });
  it('allows a paused shop to decline a private request, but never to submit or respond twice', async () => {
    const { service, rfq, row, tx, templates } = setup();
    rfq.source = 'DIRECT_SHOP';
    row.shop.status = 'PAUSED';
    await expect(service.submit(seller, 'invitation', input)).rejects.toMatchObject({
      code: 'ERR-UC19-03',
    });
    await service.decline(seller, 'invitation', { declineReason: 'TIGHT_DEADLINE' });
    expect(tx.rfq.update.mock.calls[0][0].data).toEqual({
      status: 'EXPIRED',
      expiredReason: 'SHOP_DECLINED',
    });
    expect(templates()).toEqual(['NT-UC19-03']);
    row.status = 'DECLINED';
    await expect(
      service.decline(seller, 'invitation', { declineReason: 'TIGHT_DEADLINE' }),
    ).rejects.toMatchObject({ code: 'ERR-UC19-04' });
    await expect(service.submit(seller, 'invitation', input)).rejects.toMatchObject({
      code: 'ERR-UC19-04',
    });
  });
  it('does not notify the buyer of each refusal; only the last one expires a broadcast', async () => {
    const { service, tx, templates } = setup();
    tx.invitation.count.mockResolvedValueOnce(1);
    await service.decline(seller, 'invitation', { declineReason: 'TIGHT_DEADLINE' });
    expect(tx.rfq.update).not.toHaveBeenCalled();
    expect(templates()).toEqual([]);
    await service.decline(seller, 'invitation', { declineReason: 'OTHER', declineNote: 'Bảo trì' });
    expect(tx.rfq.update.mock.calls[0][0].data.expiredReason).toBe('ALL_SHOPS_DECLINED');
    expect(templates()).toEqual(['NT-UC19-03']);
  });
  it('accepts a single renewal request for the current expired revision with a 72-hour window', async () => {
    const { service, tx, templates, quoted, row } = setup();
    quoted();
    await expect(service.requestUpdate(buyer, 'quote')).resolves.toMatchObject({
      id: 'invitation',
      updateRequestStatus: 'PENDING',
      updateDeadline: new Date(now.getTime() + 3 * DAY),
    });
    expect(templates()).toEqual(['NT-UC20-04']);
    expect(tx.rfq.update).not.toHaveBeenCalled();
    for (const state of ['PENDING', 'REJECTED', 'EXPIRED']) {
      row.updateRequestStatus = state;
      await expect(service.requestUpdate(buyer, 'quote')).rejects.toMatchObject({
        code: 'ERR-UC20-06',
      });
    }
    expect(tx.invitation.update).toHaveBeenCalledTimes(1);
  });
  it('does not renew a valid quote, a superseded revision, or a quote belonging to another buyer', async () => {
    const { service, tx, row, quoted } = setup();
    quoted();
    row.quotes[0].status = 'VALID';
    row.quotes[0].validUntil = next;
    await expect(service.requestUpdate(buyer, 'quote')).rejects.toMatchObject({
      code: 'ERR-UC20-06',
    });
    await expect(service.requestUpdate(buyer, 'old')).rejects.toMatchObject({
      code: 'ERR-UC20-06',
    });
    tx.quote.findFirst.mockResolvedValue(null);
    await expect(service.requestUpdate(buyer, 'other')).rejects.toMatchObject({
      code: 'ERR-UC20-05',
    });
    expect(tx.invitation.update).not.toHaveBeenCalled();
  });
  it('reopens expired RFQs only with a live update request and a fresh revision', async () => {
    const { service, tx, updating, templates } = setup();
    updating();
    await service.submit(seller, 'invitation', { ...input, revision: 1 });
    expect(tx.rfq.update.mock.calls[0][0].data).toEqual({
      status: 'RECEIVING_QUOTES',
      expiredReason: null,
    });
    expect(tx.invitation.update.mock.calls[0][0].data.updateRequestStatus).toBe('FULFILLED');
    expect(templates()).toEqual(['NT-UC19-04']);
  });
  it('records a rejected update without changing the RFQ or quote and refuses stale replies', async () => {
    const { service, tx, updating, row, templates } = setup();
    updating();
    await service.declineUpdate(seller, 'invitation');
    expect(tx.invitation.update.mock.calls[0][0].data.updateRequestStatus).toBe('REJECTED');
    expect(templates()).toEqual(['NT-UC19-05']);
    row.updateDeadline = past;
    await expect(
      service.submit(seller, 'invitation', { ...input, revision: 1 }),
    ).rejects.toMatchObject({ code: 'ERR-UC19-06' });
    await expect(service.declineUpdate(seller, 'invitation')).rejects.toMatchObject({
      code: 'ERR-UC19-06',
    });
    expect(tx.rfq.update).not.toHaveBeenCalled();
    expect(tx.quote.update).not.toHaveBeenCalled();
  });
});

describe('UC-18/19/20 deadline processing', () => {
  it('reminds only pending shops once and skips one-calendar-day deadlines', async () => {
    const { scheduler, tx, rfq, row, templates } = setup();
    rfq.firstSentAt = now;
    await scheduler.checkOne('rfq', now);
    expect(templates()).toEqual([]);
    rfq.firstSentAt = past;
    await scheduler.checkOne('rfq', now);
    expect(tx.invitation.update.mock.calls[0][0].data).toEqual({ remindedAt: now });
    row.remindedAt = now;
    await scheduler.checkOne('rfq', now);
    row.status = 'DECLINED';
    row.remindedAt = null;
    await scheduler.checkOne('rfq', now);
    expect(templates()).toEqual(['NT-UC18-02']);
  });
  it.each([
    ['DIRECT_SHOP', 'RESPONSE_TIMEOUT'],
    ['BROADCAST_CATEGORY', 'DEADLINE_PASSED'],
  ])('expires %s without a quote under a system lock', async (source, reason) => {
    const { scheduler, tx, rfq, lockRowsByIds, outbox } = setup();
    rfq.deadline = past;
    rfq.source = source;
    await scheduler.checkOne('rfq', now);
    expect(lockRowsByIds).toHaveBeenCalledWith(tx, 'rfqs', ['rfq']);
    expect(tx.rfq.update.mock.calls[0][0].data).toEqual({
      status: 'EXPIRED',
      expiredReason: reason,
    });
    expect(outbox.emit).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        actorId: null,
        recipients: [expect.objectContaining({ template: 'NT-UC18-04' })],
      }),
    );
  });
  it('keeps selection open after the deadline, reminds the buyer, and expires only when the last quote lapses', async () => {
    const { scheduler, tx, rfq, row, quoted, templates } = setup();
    quoted();
    rfq.deadline = past;
    row.quotes[0].status = 'VALID';
    row.quotes[0].validUntil = next;
    await scheduler.checkOne('rfq', now);
    expect(templates()).toEqual(['NT-UC20-01', 'NT-UC18-03']);
    expect(tx.rfq.update).not.toHaveBeenCalled();
    await scheduler.checkOne('rfq', next);
    expect(tx.quote.update.mock.calls[1][0].data).toEqual({ status: 'EXPIRED' });
    expect(tx.rfq.update.mock.calls[0][0].data).toEqual({
      status: 'EXPIRED',
      expiredReason: 'ALL_QUOTES_EXPIRED',
    });
  });
  it('expires only a pending update after three days without changing the expired RFQ', async () => {
    const { scheduler, updating, row, tx, templates } = setup();
    updating();
    row.updateDeadline = now;
    await scheduler.checkOne('rfq', now);
    expect(tx.invitation.update.mock.calls[0][0].data).toEqual({ updateRequestStatus: 'EXPIRED' });
    expect(tx.rfq.update).not.toHaveBeenCalled();
    expect(templates()).toEqual(['NT-UC19-05']);
  });
  it('does not send stale reminders after another transaction has already accepted or cancelled', async () => {
    const { scheduler, rfq, tx, outbox } = setup();
    for (const status of ['ACCEPTED', 'CANCELLED']) {
      rfq.status = status;
      await scheduler.checkOne('rfq', now);
    }
    expect(tx.invitation.update).not.toHaveBeenCalled();
    expect(outbox.emit).not.toHaveBeenCalled();
  });
});
