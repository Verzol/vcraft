import { HttpStatus, Injectable } from '@nestjs/common';
import { NotificationArea, Prisma, ShopChangeStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  moderationError,
  ModerationError,
  REASON_MAX,
  REASON_MIN,
} from './admin-applications.service';
import { ShopChangeDecision } from './dto/moderation.dto';

const num = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));

const shopSelect = {
  id: true,
  name: true,
  slug: true,
  address: true,
  latitude: true,
  longitude: true,
  ownerId: true,
  owner: { select: { fullName: true, email: true } },
} satisfies Prisma.ShopSelect;

type ChangeRow = Prisma.ShopChangeGetPayload<{
  include: { shop: { select: typeof shopSelect }; reviewer: { select: { fullName: true } } };
}>;

/**
 * UC-02 Alt-05: workshop name and address changes sent from UC-07 (with the proposed pin of UC-25).
 * The shop keeps its current name, address and pin until an admin approves (BR-2).
 */
@Injectable()
export class AdminShopChangesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  /** Pending requests oldest first; decided ones newest first. */
  async list(status: ShopChangeStatus = ShopChangeStatus.PENDING) {
    const [rows, counts] = await Promise.all([
      this.prisma.shopChange.findMany({
        where: { status },
        orderBy:
          status === ShopChangeStatus.PENDING
            ? [{ createdAt: 'asc' }]
            : [{ decidedAt: { sort: 'desc', nulls: 'last' } }],
        take: 100,
        include: { shop: { select: shopSelect }, reviewer: { select: { fullName: true } } },
      }),
      this.prisma.shopChange.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return {
      items: rows.map((c) => ({
        id: c.id,
        status: c.status,
        kinds: kinds(c),
        shop: { id: c.shop.id, name: c.shop.name, slug: c.shop.slug },
        owner: c.shop.owner,
        createdAt: c.createdAt,
        decidedAt: c.decidedAt,
      })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    };
  }

  /** Alt-05 step 1: current and proposed values side by side, with earlier requests of the shop. */
  async detail(id: string) {
    const change = await this.prisma.shopChange.findUnique({
      where: { id },
      include: { shop: { select: shopSelect }, reviewer: { select: { fullName: true } } },
    });
    if (!change) throw notFound();
    const earlier = await this.prisma.shopChange.findMany({
      where: { shopId: change.shopId, id: { not: id } },
      orderBy: { createdAt: 'desc' },
      include: { shop: { select: shopSelect }, reviewer: { select: { fullName: true } } },
    });
    return { ...toView(change), history: earlier.map(toView) };
  }

  /**
   * Alt-05 step 2-4. The status-guarded update is the lock: a second admin gets ERR-UC02-02 (BR-5).
   * Approving writes the name, address and pin in one transaction; rejecting keeps the shop as it is,
   * which also unlocks pin editing in UC-25 since no request is pending any more.
   */
  async decide(
    id: string,
    actor: AuthenticatedUser,
    input: { decision: ShopChangeDecision; reason?: string },
  ) {
    const reason = input.reason?.trim() ?? '';
    const approve = input.decision === 'APPROVE';
    if (!approve && (reason.length < REASON_MIN || reason.length > REASON_MAX)) {
      throw moderationError(ModerationError.INVALID_REASON, { field: 'reason' });
    }

    await this.prisma.$transaction(async (tx) => {
      const change = await tx.shopChange.findUnique({
        where: { id },
        include: { shop: { select: { id: true, name: true, ownerId: true } } },
      });
      if (!change) throw notFound();
      const status = approve ? ShopChangeStatus.APPROVED : ShopChangeStatus.REJECTED;
      const { count } = await tx.shopChange.updateMany({
        where: { id, status: ShopChangeStatus.PENDING },
        data: {
          status,
          reason: approve ? null : reason,
          reviewerId: actor.id,
          decidedAt: new Date(),
        },
      });
      if (count === 0) {
        throw moderationError(ModerationError.ALREADY_HANDLED, { status: change.status });
      }

      if (approve) {
        await tx.shop.update({
          where: { id: change.shopId },
          data: {
            ...(change.proposedName ? { name: change.proposedName } : {}),
            ...(change.proposedAddress
              ? {
                  address: change.proposedAddress,
                  latitude: change.proposedLatitude,
                  longitude: change.proposedLongitude,
                }
              : {}),
          },
        });
      }

      // The notice names the shop as the owner knows it now: the new name once approved.
      const shopName = approve ? (change.proposedName ?? change.shop.name) : change.shop.name;
      await this.outbox.emit(tx, {
        kind: `SHOP_CHANGE_${status}`,
        subjectType: 'SHOP',
        subjectId: change.shopId,
        operationKey: `shop-change:${id}:decision`,
        actorId: actor.id,
        beforeState: ShopChangeStatus.PENDING,
        afterState: status,
        recipients: [
          approve
            ? {
                userId: change.shop.ownerId,
                area: NotificationArea.SELLER,
                template: 'NT-UC02-04',
                title: 'Yêu cầu đổi thông tin xưởng đã được duyệt',
                body: `Thông tin mới của xưởng ${shopName} đã được áp dụng.`,
              }
            : {
                userId: change.shop.ownerId,
                area: NotificationArea.SELLER,
                template: 'NT-UC02-05',
                title: 'Yêu cầu đổi thông tin xưởng bị từ chối',
                body: `Yêu cầu đổi thông tin của xưởng ${shopName} bị từ chối: ${reason}`,
              },
        ],
      });
    });
    return this.detail(id);
  }
}

/** Which fields a request changes: NAME, ADDRESS or both. */
function kinds(change: { proposedName: string | null; proposedAddress: string | null }) {
  return [
    ...(change.proposedName ? ['NAME' as const] : []),
    ...(change.proposedAddress ? ['ADDRESS' as const] : []),
  ];
}

function toView(c: ChangeRow) {
  return {
    id: c.id,
    status: c.status,
    kinds: kinds(c),
    shop: { id: c.shop.id, name: c.shop.name, slug: c.shop.slug },
    owner: c.shop.owner,
    current: {
      name: c.shop.name,
      address: c.shop.address,
      latitude: num(c.shop.latitude),
      longitude: num(c.shop.longitude),
    },
    proposed: {
      name: c.proposedName,
      address: c.proposedAddress,
      latitude: num(c.proposedLatitude),
      longitude: num(c.proposedLongitude),
    },
    reason: c.reason,
    reviewer: c.reviewer,
    createdAt: c.createdAt,
    decidedAt: c.decidedAt,
  };
}

function notFound() {
  return new BusinessException(SysError.NOT_FOUND, 'Không tìm thấy yêu cầu.', HttpStatus.NOT_FOUND);
}
