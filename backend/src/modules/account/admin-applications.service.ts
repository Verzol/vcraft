import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  AccountType,
  Application,
  ApplicationStatus,
  NotificationArea,
  Prisma,
  ShopStatus,
} from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { slugify } from '../../common/utils/slug';
import { OutboxService, OutboxTemplate } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { ApplicationDecision } from './dto/application-decision.dto';

export const REASON_MIN = 10;
export const REASON_MAX = 500;

/** UC-02 Error Messages; texts match docs/design/error-codes.md §3.1. */
export const ModerationError = {
  INVALID_REASON: [
    'ERR-UC02-01',
    'Vui lòng nhập lý do (ít nhất 10 ký tự) để người nộp biết cần xử lý gì.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  ALREADY_HANDLED: [
    'ERR-UC02-02',
    'Nội dung này đã được xử lý hoặc vừa thay đổi. Vui lòng tải lại để xem trạng thái mới.',
    HttpStatus.CONFLICT,
  ],
} as const;

export const moderationError = (
  [code, message, status]: (typeof ModerationError)[keyof typeof ModerationError],
  details?: Record<string, unknown>,
) => new BusinessException(code, message, status, details);

const OUTCOME: Record<
  ApplicationDecision,
  {
    status: ApplicationStatus;
    template: OutboxTemplate;
    title: string;
    body: (shop: string, reason: string) => string;
  }
> = {
  APPROVE: {
    status: ApplicationStatus.APPROVED,
    template: 'NT-UC02-01',
    title: 'Hồ sơ bán hàng đã được duyệt',
    body: (shop) => `Hồ sơ của xưởng ${shop} đã được duyệt. Hãy chuẩn bị và mở gian hàng của bạn.`,
  },
  REQUEST_REVISION: {
    status: ApplicationStatus.NEEDS_REVISION,
    template: 'NT-UC02-02',
    title: 'Hồ sơ cần chỉnh sửa',
    body: (shop, reason) => `Hồ sơ của xưởng ${shop} cần chỉnh sửa: ${reason}`,
  },
  REJECT: {
    status: ApplicationStatus.REJECTED,
    template: 'NT-UC02-03',
    title: 'Hồ sơ bán hàng bị từ chối',
    body: (shop, reason) => `Hồ sơ của xưởng ${shop} không được duyệt: ${reason}`,
  },
};

/**
 * UC-02 Main Flow and Alt-01..04: list, read and decide seller applications.
 * Permission (Trưởng BQL or MODERATION_CATALOG) is enforced by the controller's RBAC metadata.
 */
@Injectable()
export class AdminApplicationsService {
  private readonly logger = new Logger(AdminApplicationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly assets: AssetsService,
  ) {}

  /** Step 1: pending first-come-first-served; decided groups newest decision first. */
  async list(query: { status?: ApplicationStatus; page?: number; limit?: number }) {
    const status = query.status ?? ApplicationStatus.PENDING;
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const where: Prisma.ApplicationWhereInput = { status };
    const orderBy: Prisma.ApplicationOrderByWithRelationInput[] =
      status === ApplicationStatus.PENDING
        ? [{ submittedAt: 'asc' }]
        : [{ decidedAt: { sort: 'desc', nulls: 'last' } }, { submittedAt: 'desc' }];

    const [total, rows, counts] = await Promise.all([
      this.prisma.application.count({ where }),
      this.prisma.application.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: { account: { select: { fullName: true, email: true } } },
      }),
      this.prisma.application.groupBy({
        by: ['status'],
        where: { status: { not: ApplicationStatus.DRAFT } },
        _count: { _all: true },
      }),
    ]);

    return {
      items: rows.map((a) => ({
        id: a.id,
        status: a.status,
        shopName: a.shopName,
        applicant: a.account,
        revision: a.revision,
        isResubmission: a.revision > 1,
        submittedAt: a.submittedAt,
        decidedAt: a.decidedAt,
      })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /** Steps 2-3: full application with private proofs and the decision history (BR-7). */
  async detail(id: string) {
    const application = await this.prisma.application.findUnique({
      where: { id },
      include: {
        account: { select: { id: true, fullName: true, email: true, phone: true } },
        reviewer: { select: { fullName: true } },
        events: {
          orderBy: { occurredAt: 'desc' },
          include: { actor: { select: { fullName: true } } },
        },
      },
    });
    if (!application || application.status === ApplicationStatus.DRAFT) throw notFound();

    const assets = await this.prisma.asset.findMany({
      where: { ownerKind: 'APPLICATION', ownerId: id },
      orderBy: { position: 'asc' },
    });
    const shop = await this.prisma.shop.findFirst({
      where: { applicationId: id },
      select: { id: true, slug: true, status: true },
    });

    return {
      id: application.id,
      status: application.status,
      revision: application.revision,
      shopName: application.shopName,
      proposedAddress: application.proposedAddress,
      startedYear: application.startedYear,
      privatePhone: application.privatePhone,
      intro: application.intro,
      decisionReason: application.decisionReason,
      submittedAt: application.submittedAt,
      decidedAt: application.decidedAt,
      reviewer: application.reviewer,
      applicant: application.account,
      proofs: assets.filter((a) => a.purpose === 'PROOF').map((a) => this.assets.toView(a)),
      photos: assets.filter((a) => a.purpose === 'GALLERY').map((a) => this.assets.toView(a)),
      shop,
      history: application.events.map((e) => ({
        id: e.id,
        action: e.action,
        revision: e.revision,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        reason: e.reason,
        actor: e.actor,
        occurredAt: e.occurredAt,
      })),
    };
  }

  /**
   * Step 4-6, Alt-01, Alt-02. The status-guarded update is the lock: when two admins decide at once,
   * the first commit wins and the second gets ERR-UC02-02 (BR-5).
   */
  async decide(
    id: string,
    actor: AuthenticatedUser,
    input: { decision: ApplicationDecision; reason?: string },
  ) {
    const outcome = OUTCOME[input.decision];
    const reason = input.reason?.trim() ?? '';
    if (
      input.decision !== 'APPROVE' &&
      (reason.length < REASON_MIN || reason.length > REASON_MAX)
    ) {
      throw moderationError(ModerationError.INVALID_REASON, { field: 'reason' });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const application = await tx.application.findUnique({ where: { id } });
      if (!application || application.status === ApplicationStatus.DRAFT) throw notFound();

      const now = new Date();
      const { count } = await tx.application.updateMany({
        where: { id, status: ApplicationStatus.PENDING },
        data: {
          status: outcome.status,
          decisionReason: input.decision === 'APPROVE' ? null : reason,
          reviewerId: actor.id,
          decidedAt: now,
        },
      });
      if (count === 0) {
        throw moderationError(ModerationError.ALREADY_HANDLED, { status: application.status });
      }

      await tx.applicationEvent.create({
        data: {
          applicationId: id,
          revision: application.revision,
          actorId: actor.id,
          action: outcome.status,
          fromStatus: ApplicationStatus.PENDING,
          toStatus: outcome.status,
          reason: input.decision === 'APPROVE' ? null : reason,
          occurredAt: now,
        },
      });

      const shopId = input.decision === 'APPROVE' ? await this.grantSeller(tx, application) : null;

      const shopName = application.shopName ?? '';
      await this.outbox.emit(tx, {
        kind: `APPLICATION_${outcome.status}`,
        subjectType: 'APPLICATION',
        subjectId: id,
        operationKey: `application:${id}:decision:${application.revision}`,
        actorId: actor.id,
        beforeState: ApplicationStatus.PENDING,
        afterState: outcome.status,
        recipients: [
          {
            userId: application.accountId,
            area: NotificationArea.BUYER,
            template: outcome.template,
            title: outcome.title,
            body: outcome.body(shopName, reason),
          },
        ],
      });

      return { applicationId: id, shopId };
    });

    // BR-9: workshop photos are prefilled after commit; a storage hiccup must not undo the decision.
    if (result.shopId) await this.copyPhotos(id, result.shopId);

    return this.detail(id);
  }

  /** BR-4: the account becomes ARTISAN and gets a PREPARING shop prefilled from the application. */
  private async grantSeller(tx: Prisma.TransactionClient, application: Application) {
    await tx.account.update({
      where: { id: application.accountId },
      data: { accountType: AccountType.ARTISAN },
    });
    const name = application.shopName ?? 'Xưởng mây tre';
    const shop = await tx.shop.create({
      data: {
        ownerId: application.accountId,
        applicationId: application.id,
        name,
        slug: await this.uniqueSlug(tx, name),
        address: application.proposedAddress ?? '',
        startedYear: application.startedYear,
        story: application.intro,
        status: ShopStatus.PREPARING,
      },
    });
    return shop.id;
  }

  private async uniqueSlug(tx: Prisma.TransactionClient, name: string) {
    const base = slugify(name) || 'xuong';
    for (let n = 1; ; n += 1) {
      const slug = n === 1 ? base : `${base}-${n}`;
      if (!(await tx.shop.findUnique({ where: { slug }, select: { id: true } }))) return slug;
    }
  }

  private async copyPhotos(applicationId: string, shopId: string) {
    const photos = await this.prisma.asset.findMany({
      where: { ownerKind: 'APPLICATION', ownerId: applicationId, purpose: 'GALLERY' },
      orderBy: { position: 'asc' },
    });
    for (const photo of photos) {
      try {
        await this.assets.copyToOwner(photo, {
          ownerKind: 'SHOP',
          ownerId: shopId,
          purpose: 'GALLERY',
          position: photo.position,
        });
      } catch (err) {
        this.logger.error(
          `Could not copy photo ${photo.id} to shop ${shopId}: ${(err as Error).message}`,
        );
      }
    }
  }
}

function notFound() {
  return new BusinessException(SysError.NOT_FOUND, 'Không tìm thấy hồ sơ.', HttpStatus.NOT_FOUND);
}
