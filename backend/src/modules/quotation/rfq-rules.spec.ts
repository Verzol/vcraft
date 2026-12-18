import type { Quote, Rfq } from '@prisma/client';
import { AssetsService } from '../assets/assets.service';
import type { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import {
  deadlineFor,
  declineValues,
  quoteValues,
  quoteView,
  requestValues,
  vnDay,
} from './rfq-rules';
import { sellerView, buyerView } from './rfq-read.service';

const now = new Date('2026-12-31T17:05:00Z');
const shopId = '5709308a-5aef-4ebb-a86a-27052421997a';
const request = {
  source: 'DIRECT_SHOP',
  status: 'SENT',
  targetShopId: shopId,
  deliveryMethod: 'PICKUP',
  quantity: 500,
  unit: 'chiếc',
  specifications: 'Giỏ mây',
} as const;
const address = {
  provinceCode: '01',
  wardCode: '00004',
  phone: '0987654321',
  addressDetail: 'Số 12',
};
const quote = {
  unitPrice: 85000,
  shippingFee: 0,
  leadTime: 21,
  depositPercent: 30,
  validUntil: '2027-01-02',
};
const code = (id: string) => expect.objectContaining({ code: 'ERR-UC' + id });

describe('UC-18 draft and send validation', () => {
  it('uses the VN calendar, not UTC, at midnight and defaults private requests to three days', () => {
    expect(vnDay(now)).toBe('2027-01-01');
    expect(requestValues(request, null, now).deadline?.toISOString()).toBe(
      '2027-01-04T16:59:59.999Z',
    );
    expect(deadlineFor('2027-01-31', now, 30).toISOString()).toBe('2027-01-31T16:59:59.999Z');
    expect(deadlineFor('2027-04-01', now, 90).toISOString()).toBe('2027-04-01T16:59:59.999Z');
  });
  it.each(['2027-01-01', '2027-02-01', '2027-02-30', '2027-01-02T00:00:00Z'])(
    'rejects %s as a response day',
    (deadline) => {
      expect(() => requestValues({ ...request, deadline }, null, now)).toThrow(code('18-03'));
    },
  );
  it('keeps a partial draft, requires complete data to send, and drops private fields on broadcast', () => {
    const draft = requestValues(
      { status: 'DRAFT', source: 'DIRECT_SHOP', targetShopId: shopId },
      null,
      now,
    );
    expect(draft).toMatchObject({
      quantity: 1,
      deliveryMethod: 'PICKUP',
      specifications: '',
      deadline: null,
    });
    expect(() => requestValues({ status: 'SENT' }, draft as Rfq, now)).toThrow(code('18-01'));
    const broadcast = { ...request, source: 'BROADCAST_CATEGORY' as const, categoryId: shopId };
    expect(() => requestValues(broadcast, null, now)).toThrow(code('18-03'));
    expect(
      requestValues({ ...broadcast, deadline: '2027-01-02' }, draft as Rfq, now),
    ).toMatchObject({ targetShopId: null, sampleProductId: null });
  });
  it.each([
    { specifications: '  ' },
    { quantity: 0 },
    { quantity: 1.5 },
    { quantity: 1000001 },
    { unit: ' ' },
    { unit: 'a'.repeat(31) },
    { desiredDate: '2026-12-31' },
    { targetShopId: 'not-a-shop' },
    { deliveryMethod: 'SHOP_DELIVERY' as const },
  ])('rejects invalid input %j', (partial) => {
    expect(() => requestValues({ ...request, ...partial }, null, now)).toThrow(code('18-01'));
  });
  it.each([
    ['unknown province', { provinceCode: '00' }],
    ['ward in another province', { wardCode: '01273' }],
    ['missing ward', { wardCode: '' }],
    ['overlong detail', { addressDetail: 'a'.repeat(151) }],
    ['empty detail', { addressDetail: '  ' }],
    ['invalid phone', { phone: '123' }],
  ])('rejects delivery with %s', (_, partial) => {
    expect(() =>
      requestValues(
        {
          ...request,
          deliveryMethod: 'SHOP_DELIVERY',
          recipientSnapshot: { ...address, ...(partial as object) },
        },
        null,
        now,
      ),
    ).toThrow(code('18-01'));
  });
  it('keeps incomplete delivery drafts, requires fields on send and clears an address for pickup', () => {
    const incomplete = requestValues(
      {
        ...request,
        status: 'DRAFT',
        deliveryMethod: 'SHOP_DELIVERY',
        recipientSnapshot: { provinceCode: '01' },
      },
      null,
      now,
    );
    expect(incomplete).toMatchObject({
      deliveryMethod: 'SHOP_DELIVERY',
      recipientSnapshot: { provinceCode: '01' },
    });
    expect(() => requestValues({ status: 'SENT' }, incomplete as Rfq, now)).toThrow(code('18-01'));
    expect(requestValues({ deliveryMethod: 'PICKUP' }, incomplete as Rfq, now)).toMatchObject({
      recipientSnapshot: null,
    });
  });
  it.each([[shopId, shopId], ['bad-id'], Array(6).fill(shopId)])(
    'rejects duplicate, malformed or excess sample uploads',
    (...ids: string[]) => {
      expect(() => requestValues({ ...request, sampleAssetIds: ids }, null, now)).toThrow(
        code('18-02'),
      );
    },
  );
  it('does not permit caller-chosen RFQ ownership or document uploads into an RFQ', async () => {
    const service = new AssetsService({} as never, {} as never, {} as never);
    const buyer = { id: 'buyer', accountType: 'BUYER' } as AuthenticatedUser;
    const file = {
      mimetype: 'application/pdf',
      size: 5,
      buffer: Buffer.from('%PDF-'),
    } as Express.Multer.File;
    await expect(
      service.uploadAsset(file, { ownerKind: 'RFQ', purpose: 'SAMPLE' }, buyer),
    ).rejects.toMatchObject({ code: 'ERR-UC18-02' });
    const image = {
      mimetype: 'image/jpeg',
      size: 4,
      buffer: Buffer.from([255, 216, 255, 224]),
    } as Express.Multer.File;
    await expect(
      service.uploadAsset(image, { ownerKind: 'RFQ', purpose: 'SAMPLE', ownerId: shopId }, buyer),
    ).rejects.toMatchObject({ code: 'ERR-UC18-02' });
  });
});

describe('UC-19 quote validation and monetary projection', () => {
  it('applies the artisan deposit deadline, ignores it for zero, and rounds half a VND upwards', () => {
    const fields = quoteValues(quote, 'PICKUP', now);
    expect(fields.depositDeadlineDays).toBe(3);
    expect(quoteView(fields as Quote, 500)).toMatchObject({
      amount: 42500000,
      depositDue: 12750000,
    });
    expect(quoteView({ ...fields, unitPrice: 1005n } as Quote, 1).depositDue).toBe(302);
    expect(
      quoteValues({ ...quote, depositPercent: 0, depositDeadlineDays: 999 }, 'PICKUP', now)
        .depositDeadlineDays,
    ).toBeNull();
    expect(
      quoteValues({ ...quote, depositDeadlineDays: 14 }, 'PICKUP', now).depositDeadlineDays,
    ).toBe(14);
  });
  it.each([
    { unitPrice: 999 },
    { unitPrice: 1_000_000_001 },
    { leadTime: 0 },
    { leadTime: 366 },
    { shippingFee: 1 },
    { depositPercent: 40 },
    { depositDeadlineDays: 0 },
    { depositDeadlineDays: 15 },
    { validUntil: '2027-01-01' },
    { validUntil: '2027-04-02' },
    { terms: 'a'.repeat(501) },
  ])('rejects quote %j', (partial) => {
    expect(() => quoteValues({ ...quote, ...partial }, 'PICKUP', now)).toThrow(code('19-01'));
  });
  it('requires a reason and a nonblank OTHER explanation', () => {
    expect(() => declineValues({ declineReason: 'OTHER', declineNote: ' ' })).toThrow(
      code('19-01'),
    );
    expect(declineValues({ declineReason: 'OTHER', declineNote: ' Không phù hợp ' })).toEqual({
      declineReason: 'OTHER',
      declineNote: 'Không phù hợp',
    });
  });
});

describe('UC-21 sealed projections', () => {
  const winner = {
    id: 'order',
    shopId,
    state: 'PENDING_PRODUCTION',
    recipientSnapshot: {
      fullName: 'Buyer Name',
      ...address,
      provinceName: 'Thành phố Hà Nội',
      wardName: 'Phường Ba Đình',
    },
  };
  const row = {
    ...request,
    id: 'rfq',
    code: 'YC-2027-0001',
    source: 'BROADCAST_CATEGORY',
    targetShopId: null,
    buyerId: 'private-buyer-id',
    status: 'RECEIVING_QUOTES',
    desiredDate: new Date('2027-01-20'),
    recipientSnapshot: {
      ...winner.recipientSnapshot,
      addressDetail: 'House',
    },
    cancelReason: 'private reason',
    orders: [],
    events: [
      { id: 'sent', actorId: 'private-buyer-id', action: 'SENT', toState: 'SENT' },
      {
        id: 'other',
        actorId: 'other-owner',
        action: 'FIRST_QUOTE',
        fromState: 'SENT',
        toState: 'RECEIVING_QUOTES',
      },
    ],
  };
  const invitation = {
    id: 'invitation',
    status: 'PENDING',
    shopId,
    shop: { name: 'Xưởng', status: 'ACTIVE' },
    quotes: [],
    rfq: row,
  };
  it('does not leak another shop, contact fields, or cancellation text to an unquoted recipient', () => {
    const view = sellerView(invitation as never, 'owner', [], now);
    expect(view.rfq).toMatchObject({
      status: 'SENT',
      recipientSnapshot: { provinceName: 'Thành phố Hà Nội', wardName: 'Phường Ba Đình' },
      desiredDate: '2027-01-20',
    });
    expect(view.rfq.events).toHaveLength(1);
    expect(JSON.stringify(view)).not.toMatch(
      /private|Buyer Name|0987654321|House|other|quoteCount|actorId|buyerId|RECEIVING_QUOTES/,
    );
  });
  it('uses only the winning shop’s order snapshot and exposes no raw event actors', () => {
    const view = sellerView(
      {
        ...invitation,
        status: 'QUOTED',
        rfq: { ...row, status: 'ACCEPTED', orders: [winner] },
      } as never,
      'owner',
      [],
      now,
    );
    expect(view.rfq).toMatchObject({
      orderId: 'order',
      recipientSnapshot: winner.recipientSnapshot,
    });
    expect(view.rfq.events[0]).not.toHaveProperty('actorId');
  });
  it('keeps the other invited shop masked even after acceptance', () => {
    const view = sellerView(
      {
        ...invitation,
        shopId: 'other-shop',
        status: 'QUOTED',
        rfq: { ...row, status: 'ACCEPTED', orders: [winner] },
      } as never,
      'other-owner',
      [],
      now,
    );
    expect(view.rfq.recipientSnapshot).toEqual({
      provinceName: 'Thành phố Hà Nội',
      wardName: 'Phường Ba Đình',
    });
    expect(view.rfq).not.toHaveProperty('orderId');
    expect(JSON.stringify(view)).not.toMatch(/Buyer Name|0987654321|House/);
  });
  it('counts one quote per invitation, not per revision, for the buyer', () => {
    const version = quoteValues(quote, 'PICKUP', now);
    const view = buyerView(
      {
        ...row,
        invitations: [{ ...invitation, status: 'QUOTED', quotes: [version, version] }, invitation],
      } as never,
      [],
      now,
    );
    expect(view.quoteCount).toBe(1);
    expect(view.invitations[0].quotes).toHaveLength(2);
    expect(view.events.map((e) => e.actor)).toEqual(['BUYER', 'SHOP']);
  });
});
