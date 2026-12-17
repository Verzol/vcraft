import { Injectable } from '@nestjs/common';
import type { Prisma, Rfq, RfqEvent, RfqStatus } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { BuyerRfqQuery, InvitationQuery } from './dto/rfq.dto';
import { sellerAddress } from './rfq-address';
import { fail } from './rfq-errors';
import { quoteView, requireBuyer, requireShop, sampleAssetView } from './rfq-rules';

const limit = 10;
const details = {
  category: { select: { name: true } },
  targetShop: { select: { name: true } },
  events: { orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.RfqInclude;

const quoted = {
  shop: { select: { name: true, status: true } },
  quotes: { orderBy: { revision: 'desc' } },
} satisfies Prisma.InvitationInclude;

const buyerInclude = {
  ...details,
  invitations: { include: quoted, orderBy: { shop: { name: 'asc' } } },
  orders: { where: { kind: 'CUSTOM' }, select: { id: true, state: true }, take: 1 },
} satisfies Prisma.RfqInclude;

function sellerInclude(shopId: string) {
  return {
    ...quoted,
    rfq: {
      include: {
        ...details,
        orders: {
          where: { kind: 'CUSTOM', shopId },
          select: { id: true, shopId: true, state: true, recipientSnapshot: true },
          take: 1,
        },
      },
    },
  } satisfies Prisma.InvitationInclude;
}

type BuyerRfq = Prisma.RfqGetPayload<{ include: typeof buyerInclude }>;
type SellerInvitation = Prisma.InvitationGetPayload<{ include: ReturnType<typeof sellerInclude> }>;
type Quoted = Prisma.InvitationGetPayload<{ include: typeof quoted }>;
type Sample = ReturnType<typeof sampleAssetView>;

function invitationView(row: Quoted, quantity: number, now: Date) {
  const { id, shopId, status, declineReason, declineNote, updateDeadline, updateRequestedAt } = row;
  const stale = row.updateRequestStatus === 'PENDING' && updateDeadline && updateDeadline <= now;
  return {
    id,
    shopId,
    shopName: row.shop.name,
    shopStatus: row.shop.status,
    status,
    declineReason,
    declineNote,
    updateRequestStatus: stale ? 'EXPIRED' : row.updateRequestStatus,
    updateDeadline,
    updateRequestedAt,
    quotes: row.quotes.map((quote) => ({
      ...quoteView(quote, quantity),
      status: quote.status === 'VALID' && quote.validUntil <= now ? 'EXPIRED' : quote.status,
    })),
  };
}

function history(events: RfqEvent[], buyerId: string, sellerId?: string, quotedBySeller = false) {
  const visibleState = (state: RfqStatus | null) =>
    sellerId && !quotedBySeller && state === 'RECEIVING_QUOTES' ? 'SENT' : state;
  return events
    .filter(
      (event) =>
        !sellerId ||
        (event.toState !== 'DRAFT' &&
          (!event.actorId || event.actorId === buyerId || event.actorId === sellerId)),
    )
    .map(({ id, action, fromState, toState, actorId, occurredAt }) => ({
      id,
      action,
      occurredAt,
      fromState: visibleState(fromState),
      toState: visibleState(toState),
      actor: !actorId ? 'SYSTEM' : actorId === buyerId ? 'BUYER' : 'SHOP',
    }));
}

function fields(row: Prisma.RfqGetPayload<{ include: typeof details }>, assets: Sample[]) {
  const {
    id,
    code,
    source,
    status,
    targetShopId,
    sampleProductId,
    sampleProductSnapshot,
    categoryId,
    specifications,
    quantity,
    unit,
    deliveryMethod,
    desiredDate,
    firstSentAt,
    deadline,
    extensionCount,
    expiredReason,
  } = row;
  return {
    id,
    code,
    source,
    status,
    targetShopId,
    sampleProductId,
    sampleProductSnapshot,
    categoryId,
    specifications,
    quantity,
    unit,
    deliveryMethod,
    desiredDate: desiredDate?.toISOString().slice(0, 10) ?? null,
    firstSentAt,
    deadline,
    extensionCount,
    expiredReason,
    categoryName: row.category?.name ?? null,
    shopName: row.targetShop?.name ?? null,
    assets,
  };
}

export function buyerView(row: BuyerRfq, assets: Sample[], now: Date) {
  return {
    ...fields(row, assets),
    createdAt: row.createdAt,
    recipientSnapshot: row.recipientSnapshot,
    cancelReason: row.cancelReason,
    events: history(row.events, row.buyerId),
    orderId: row.orders[0]?.id ?? null,
    orderState: row.orders[0]?.state ?? null,
    quoteCount: row.invitations.filter((invitation) => invitation.status === 'QUOTED').length,
    invitations: row.invitations.map((invitation) => invitationView(invitation, row.quantity, now)),
  };
}

// Do not spread the database record: a shop must never learn who else responded,
// the winning order ID, or the buyer's contact data from another shop's invitation.
export function sellerView(row: SellerInvitation, sellerId: string, assets: Sample[], now: Date) {
  const rfq = row.rfq;
  const winner =
    rfq.status === 'ACCEPTED' ? rfq.orders.find((order) => order.shopId === row.shopId) : undefined;
  const ownQuote = row.status === 'QUOTED';
  return {
    ...invitationView(row, rfq.quantity, now),
    rfq: {
      ...fields(rfq, assets),
      status: !ownQuote && rfq.status === 'RECEIVING_QUOTES' ? 'SENT' : rfq.status,
      expiredReason: !ownQuote && rfq.source === 'BROADCAST_CATEGORY' ? null : rfq.expiredReason,
      events: history(rfq.events, rfq.buyerId, sellerId, ownQuote),
      recipientSnapshot: winner ? winner.recipientSnapshot : sellerAddress(rfq.recipientSnapshot),
      ...(winner ? { orderId: winner.id, orderState: winner.state } : {}),
      ...(ownQuote ? { cancelReason: rfq.cancelReason } : {}),
    },
  };
}

export function tabFilter(tab: InvitationQuery['tab'], now: Date): Prisma.InvitationWhereInput {
  const active: Prisma.InvitationWhereInput = {
    rfq: { status: { in: ['SENT', 'RECEIVING_QUOTES'] }, deadline: { gt: now } },
  };
  const pending: Prisma.InvitationWhereInput = { status: 'PENDING', ...active };
  const quotedTab: Prisma.InvitationWhereInput = {
    status: 'QUOTED',
    OR: [
      { rfq: { status: 'RECEIVING_QUOTES' } },
      { rfq: { status: 'EXPIRED' }, updateRequestStatus: 'PENDING', updateDeadline: { gt: now } },
    ],
  };
  const declined: Prisma.InvitationWhereInput = { status: 'DECLINED', ...active };
  switch (tab) {
    case 'PENDING':
      return pending;
    case 'QUOTED':
      return quotedTab;
    case 'DECLINED':
      return declined;
    case 'CLOSED':
      return { NOT: { OR: [pending, quotedTab, declined] } };
    default:
      return {};
  }
}

function codeFilter(q?: string): Prisma.RfqWhereInput {
  const value = q?.trim();
  return value ? { code: { contains: value.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } } : {};
}

async function samples(tx: Prisma.TransactionClient, rows: Rfq[]) {
  const map = new Map<string, Sample[]>();
  if (!rows.length) return map;
  const files = await tx.asset.findMany({
    where: { ownerKind: 'RFQ', purpose: 'SAMPLE', ownerId: { in: rows.map((row) => row.id) } },
    select: { id: true, ownerId: true, uploadedById: true, thumbnailKey: true },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  });
  const owners = new Map(rows.map((row) => [row.id, row.buyerId]));
  for (const asset of files) {
    if (!asset.ownerId || asset.uploadedById !== owners.get(asset.ownerId)) continue;
    const list = map.get(asset.ownerId) ?? [];
    list.push(sampleAssetView(asset));
    map.set(asset.ownerId, list);
  }
  return map;
}

@Injectable()
export class RfqReadService {
  constructor(private readonly prisma: PrismaService) {}

  private async read<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) {
    try {
      return await this.prisma.$transaction(operation, { isolationLevel: 'RepeatableRead' });
    } catch (error) {
      if (error instanceof BusinessException) throw error;
      fail('21-02');
    }
  }

  listBuyer(user: AuthenticatedUser, { q, tab, page = 1 }: BuyerRfqQuery) {
    const buyerId = requireBuyer(user, '21-01');
    const where: Prisma.RfqWhereInput = { buyerId, ...codeFilter(q) };
    if (tab === 'PROCESSING') where.status = { in: ['SENT', 'RECEIVING_QUOTES'] };
    else if (tab && tab !== 'ALL') where.status = tab;
    return this.read(async (tx) => {
      const total = await tx.rfq.count({ where });
      const rows = await tx.rfq.findMany({
        where,
        include: buyerInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: (page - 1) * limit,
      });
      const images = await samples(tx, rows);
      const now = new Date();
      return {
        items: rows.map((row) => buyerView(row, images.get(row.id) ?? [], now)),
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  buyerDetail(user: AuthenticatedUser, id: string) {
    const buyerId = requireBuyer(user, '21-01');
    return this.read(async (tx) => {
      const row = await tx.rfq.findFirst({ where: { id, buyerId }, include: buyerInclude });
      if (!row) fail('21-01');
      return buyerView(row, (await samples(tx, [row])).get(id) ?? [], new Date());
    });
  }

  listSeller(user: AuthenticatedUser, { q, tab, page = 1 }: InvitationQuery) {
    const shopId = requireShop(user, '21-01');
    const now = new Date();
    const where: Prisma.InvitationWhereInput = {
      shopId,
      AND: [{ rfq: codeFilter(q) }, tabFilter(tab, now)],
    };
    return this.read(async (tx) => {
      const total = await tx.invitation.count({ where });
      const rows = await tx.invitation.findMany({
        where,
        include: sellerInclude(shopId),
        orderBy: [{ rfq: { firstSentAt: 'desc' } }, { id: 'desc' }],
        take: limit,
        skip: (page - 1) * limit,
      });
      const images = await samples(
        tx,
        rows.map((row) => row.rfq),
      );
      return {
        items: rows.map((row) => sellerView(row, user.id, images.get(row.rfqId) ?? [], now)),
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  sellerDetail(user: AuthenticatedUser, id: string) {
    return this.read((tx) => this.sellerDetailIn(tx, user, id));
  }

  async sellerDetailIn(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string) {
    const shopId = requireShop(user, '21-01');
    // Notification targets carry an RFQ ID; direct links carry an invitation ID.
    const row = await tx.invitation.findFirst({
      where: { shopId, OR: [{ id }, { rfqId: id }] },
      include: sellerInclude(shopId),
    });
    if (!row) fail('21-01');
    return sellerView(
      row,
      user.id,
      (await samples(tx, [row.rfq])).get(row.rfqId) ?? [],
      new Date(),
    );
  }
}
