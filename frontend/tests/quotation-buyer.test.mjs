import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canClone,
  canExtend,
  compareInvitations,
  dayVN,
  depositState,
  quoteActions,
  requestHint,
  validDeadline,
} from '../src/components/storefront/rfq/buyer-model.ts';
import { requestForProduct } from '../src/lib/rfq-links.ts';

const now = Date.parse('2026-12-17T17:01:00Z');
const current = {
  revision: 2,
  status: 'VALID',
  amount: 50000,
  leadTime: 7,
  depositPercent: 0,
  depositDue: 0,
  validUntil: '2026-12-21T16:59:59Z',
};
const offer = { quotes: [current, { ...current, revision: 1, status: 'CLOSED', amount: 25000 }] };
const rfq = {
  source: 'DIRECT_SHOP',
  status: 'RECEIVING_QUOTES',
  deadline: '2026-12-17T16:59:59Z',
  deliveryMethod: 'PICKUP',
  invitations: [offer],
};
const expired = { ...rfq, status: 'EXPIRED', expiredReason: 'RESPONSE_TIMEOUT', extensionCount: 0 };

test('UC-18 | date boundaries follow the calendar in Vietnam, including a year change', () => {
  assert.equal(dayVN(now), '2026-12-18');
  assert.equal(validDeadline('2026-12-18', now), false);
  assert.equal(validDeadline('2026-12-19', now), true);
  assert.equal(validDeadline('2027-01-17', now), true);
  assert.equal(validDeadline('2027-01-18', now), false);
  assert.equal(validDeadline('', now), false);
});

test('UC-18 | never submit static catalog identifiers as product IDs', () => {
  assert.equal(requestForProduct('prd-01'), '/rfqs/new');
  const id = crypto.randomUUID();
  assert.equal(requestForProduct(id), '/rfqs/new?sampleProductId=' + id);
});

test('UC-21 | a buyer who leaves the page open stops seeing stale pending labels', () => {
  const deadline = '2026-12-22T16:00:00Z';
  const request = {
    ...expired,
    invitations: [{ ...offer, updateRequestStatus: 'PENDING', updateDeadline: deadline }],
  };
  assert.equal(requestHint(request, now), 'Đang chờ cập nhật giá');
  assert.notEqual(requestHint(request, Date.parse(deadline)), 'Đang chờ cập nhật giá');
  assert.equal(requestHint({ ...rfq, invitations: [] }, now), 'Đã đóng nhận báo giá');
});

test('UC-18 | only an unanswered private request can be extended, and only once', () => {
  assert.equal(canExtend(expired), true);
  for (const change of [
    { source: 'BROADCAST_CATEGORY' },
    { extensionCount: 1 },
    { expiredReason: 'SHOP_DECLINED' },
    { status: 'CANCELLED' },
  ]) {
    assert.equal(canExtend({ ...expired, ...change }), false);
  }
  assert.equal(canClone(expired), true);
  assert.equal(canClone(rfq), false);
  assert.equal(canClone({ ...rfq, status: 'ACCEPTED', orderState: 'CANCELLED' }), true);
  assert.equal(canClone({ ...rfq, status: 'ACCEPTED', orderState: 'COMPLETED' }), false);
});

test('UC-20 | only the latest price is compared and a closed RFQ deadline does not expire it', () => {
  const other = { quotes: [{ ...current, amount: 40000, leadTime: 12 }] };
  const list = [offer, { quotes: [] }, other];
  assert.deepEqual(compareInvitations(list, 'amount'), [other, offer, list[1]]);
  assert.deepEqual(compareInvitations(list, 'leadTime'), [offer, other, list[1]]);
  assert.equal(quoteActions(rfq, offer, now).canAccept, true);
  assert.equal(quoteActions(rfq, offer, now).quote.revision, 2);
  assert.equal(requestHint(rfq, now), 'Chờ Buyer lựa chọn');
});

test('UC-20 | closed and superseded quotes cannot be accepted', () => {
  for (const change of [{ status: 'CANCELLED' }, { status: 'ACCEPTED' }]) {
    assert.equal(quoteActions({ ...rfq, ...change }, offer, now).canAccept, false);
  }
  for (const change of [
    { status: 'CLOSED' },
    { status: 'EXPIRED' },
  ]) {
    assert.equal(
      quoteActions(rfq, { quotes: [{ ...current, ...change }, current] }, now).canAccept,
      false,
    );
  }
  assert.equal(quoteActions(rfq, { quotes: [] }, now), null);
});

test('UC-20 | home delivery can be accepted with or without a deposit', () => {
  const delivery = { ...rfq, deliveryMethod: 'SHOP_DELIVERY' };
  assert.equal(quoteActions(delivery, offer, now).canAccept, true);
  for (const depositPercent of [30, 50]) {
    const quote = { ...current, depositPercent, depositDue: 15000 };
    assert.equal(quoteActions(delivery, { quotes: [quote] }, now).canAccept, true);
  }
});

test('UC-20 Alt-06 | a deposit can be paid only while the order waits for it and is in time', () => {
  const order = {
    state: 'PENDING_PRODUCTION',
    paymentState: 'UNPAID',
    depositDue: 15000,
    depositDueAt: new Date(now + 1000).toISOString(),
  };
  assert.deepEqual(depositState(order, now), { waiting: true, canPay: true });
  assert.deepEqual(depositState(order, now + 1000), { waiting: true, canPay: false });
  for (const change of [{ depositDue: 0 }, { paymentState: 'DEPOSIT_PAID' }, { state: 'CANCELLED' }])
    assert.equal(depositState({ ...order, ...change }, now).waiting, false);
});

test('UC-20/21 | an expired quote can be refreshed but an existing request cannot be duplicated', () => {
  const later = Date.parse(current.validUntil) + 1;
  assert.equal(quoteActions(rfq, offer, later).canUpdate, true);
  for (const updateRequestStatus of ['PENDING', 'REJECTED', 'EXPIRED']) {
    assert.equal(quoteActions(expired, { ...offer, updateRequestStatus }, later).canUpdate, false);
  }
  assert.equal(
    requestHint({ ...expired, invitations: [{ ...offer, updateRequestStatus: 'PENDING' }] }, later),
    'Đang chờ cập nhật giá',
  );
});
