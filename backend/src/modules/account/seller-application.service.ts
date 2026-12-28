import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AccountType,
  AdminStatus,
  Application,
  ApplicationStatus,
  Asset,
  NotificationArea,
  PermissionGroup,
  Prisma,
} from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import {
  OutboxRecipient,
  OutboxService,
  OutboxTemplate,
} from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IMAGE_MIMES } from '../assets/asset.constants';
import { AssetsService } from '../assets/assets.service';
import { SellerApplicationDto } from './dto/seller-application.dto';

const VN_PHONE_PATTERN = /^0\d{9}$/;
const MIN_STARTED_YEAR = 1900;
const MAX_PROOFS = 5;
const MAX_PHOTOS = 10;
const PROOF = 'PROOF';
const PHOTO = 'GALLERY';
/** Statuses in which the owner may still edit the single application row (BR-3, BR-6). */
const EDITABLE: ApplicationStatus[] = [ApplicationStatus.DRAFT, ApplicationStatus.NEEDS_REVISION];

/** UC-01 Error Messages; texts match docs/design/error-codes.md §3.1. */
const SellerAppError = {
  ALREADY_SUBMITTED: [
    'ERR-UC01-01',
    'Bạn đã có hồ sơ bán hàng. Mỗi tài khoản chỉ được gửi một hồ sơ.',
    HttpStatus.CONFLICT,
  ],
  MISSING_PROOF: [
    'ERR-UC01-02',
    'Vui lòng tải lên ít nhất một giấy tờ minh chứng hộ làng nghề.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  INVALID_IMAGE: [
    'ERR-UC01-03',
    'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  INVALID_INFO: [
    'ERR-UC01-04',
    'Vui lòng kiểm tra lại các trường được đánh dấu.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
} as const;

const sellerAppError = (
  [code, message, status]: (typeof SellerAppError)[keyof typeof SellerAppError],
  details?: Record<string, unknown>,
) => new BusinessException(code, message, status, details);

type AppFields = Pick<
  Application,
  'shopName' | 'proposedAddress' | 'startedYear' | 'privatePhone' | 'intro'
>;

/**
 * UC-01: the buyer's single seller application. One row per account (data dictionary `applications`):
 * the draft becomes PENDING on submit; a NEEDS_REVISION application is edited and resubmitted on the
 * same row with `revision + 1` (Alt-07).
 */
@Injectable()
export class SellerApplicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly assets: AssetsService,
  ) {}

  /** `GET /me/seller-applications`: account prefill plus the current application (draft included). */
  async getCurrent(user: AuthenticatedUser) {
    this.assertNotAdmin(user);
    const [account, application] = await Promise.all([
      this.prisma.account.findUniqueOrThrow({
        where: { id: user.id },
        select: { fullName: true, email: true, phone: true },
      }),
      this.findCurrent(this.prisma, user.id),
    ]);
    return {
      account,
      application: application ? await this.toView(application) : null,
    };
  }

  /** UC-01 Alt-06: saves partial data as a draft; no admin is notified. */
  async saveDraft(user: AuthenticatedUser, dto: SellerApplicationDto) {
    this.assertBuyer(user);
    const fields = this.draftFields(dto);

    const application = await this.prisma.$transaction(async (tx) => {
      const current = await this.findCurrent(tx, user.id);
      if (current && !EDITABLE.includes(current.status)) {
        throw sellerAppError(SellerAppError.ALREADY_SUBMITTED, { status: current.status });
      }
      const saved = current
        ? await tx.application.update({ where: { id: current.id }, data: fields })
        : await this.createRow(tx, user.id, ApplicationStatus.DRAFT, fields);
      await this.bindAssets(tx, user.id, saved.id, dto);
      return saved;
    });

    return { application: await this.toView(application) };
  }

  /** UC-01 Main Flow steps 5-7 and Alt-07: validates, moves to PENDING and notifies moderators. */
  async submit(user: AuthenticatedUser, dto: SellerApplicationDto) {
    this.assertBuyer(user);

    const application = await this.prisma.$transaction(async (tx) => {
      const current = await this.findCurrent(tx, user.id);
      // Alt-02 is checked before the fields so a sent application always answers ERR-UC01-01.
      if (current && !EDITABLE.includes(current.status)) {
        throw sellerAppError(SellerAppError.ALREADY_SUBMITTED, { status: current.status });
      }
      const fields = this.submitFields(dto);

      const target =
        current ?? (await this.createRow(tx, user.id, ApplicationStatus.DRAFT, fields));
      await this.bindAssets(tx, user.id, target.id, dto);
      const proofCount = await tx.asset.count({
        where: { ownerKind: 'APPLICATION', ownerId: target.id, purpose: PROOF },
      });
      if (proofCount === 0) {
        throw sellerAppError(SellerAppError.MISSING_PROOF, { field: 'proofAssetIds' });
      }

      const isResubmit = current?.status === ApplicationStatus.NEEDS_REVISION;
      const revision = isResubmit ? current.revision + 1 : target.revision;
      // Conditional update: a concurrent submit of the same row loses here (BR-2).
      const { count } = await tx.application.updateMany({
        where: { id: target.id, status: { in: EDITABLE } },
        data: {
          ...fields,
          status: ApplicationStatus.PENDING,
          revision,
          submittedAt: new Date(),
        },
      });
      if (count === 0) {
        throw sellerAppError(SellerAppError.ALREADY_SUBMITTED);
      }
      // UC-02 BR-7: the submission is part of the moderation history.
      await tx.applicationEvent.create({
        data: {
          applicationId: target.id,
          revision,
          actorId: user.id,
          action: isResubmit ? 'RESUBMITTED' : 'SUBMITTED',
          fromStatus: current?.status ?? ApplicationStatus.DRAFT,
          toStatus: ApplicationStatus.PENDING,
        },
      });

      const template = isResubmit ? 'NT-UC01-02' : 'NT-UC01-01';
      await this.outbox.emit(tx, {
        kind: isResubmit ? 'APPLICATION_RESUBMITTED' : 'APPLICATION_SUBMITTED',
        subjectType: 'APPLICATION',
        subjectId: target.id,
        operationKey: `application:${target.id}:submit:${revision}`,
        actorId: user.id,
        beforeState: current?.status ?? ApplicationStatus.DRAFT,
        afterState: ApplicationStatus.PENDING,
        recipients: await this.moderators(tx, template, fields.shopName ?? ''),
      });

      return tx.application.findUniqueOrThrow({ where: { id: target.id } });
    });

    return { application: await this.toView(application) };
  }

  private findCurrent(db: Prisma.TransactionClient | PrismaService, accountId: string) {
    return db.application.findFirst({
      where: { accountId },
      orderBy: { revision: 'desc' },
    });
  }

  private async createRow(
    tx: Prisma.TransactionClient,
    accountId: string,
    status: ApplicationStatus,
    fields: Partial<AppFields>,
  ) {
    try {
      return await tx.application.create({ data: { accountId, status, revision: 1, ...fields } });
    } catch (err) {
      // UNIQUE(account_id, revision): another request created the row first.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw sellerAppError(SellerAppError.ALREADY_SUBMITTED);
      }
      throw err;
    }
  }

  /**
   * Attaches images the caller uploaded with ownerKind=APPLICATION to this application, in list
   * order. Images dropped from a list are detached (owner_id NULL) for the orphan cleanup job.
   */
  private async bindAssets(
    tx: Prisma.TransactionClient,
    accountId: string,
    applicationId: string,
    dto: SellerApplicationDto,
  ) {
    const lists: [string, string[] | undefined, number][] = [
      [PROOF, dto.proofAssetIds, MAX_PROOFS],
      [PHOTO, dto.photoAssetIds, MAX_PHOTOS],
    ];
    const requested = lists.flatMap(([, ids]) => ids ?? []);
    if (new Set(requested).size !== requested.length) {
      throw sellerAppError(SellerAppError.INVALID_IMAGE);
    }

    const found = requested.length
      ? await tx.asset.findMany({ where: { id: { in: requested } } })
      : [];
    const byId = new Map(found.map((a) => [a.id, a]));

    for (const [purpose, ids, max] of lists) {
      if (ids === undefined) continue;
      if (ids.length > max) {
        throw sellerAppError(SellerAppError.INVALID_IMAGE, { field: fieldOf(purpose) });
      }
      for (const id of ids) {
        const asset = byId.get(id);
        if (!asset || !this.isBindable(asset, accountId, applicationId)) {
          throw sellerAppError(SellerAppError.INVALID_IMAGE, {
            field: fieldOf(purpose),
            assetId: id,
          });
        }
      }
      await tx.asset.updateMany({
        where: {
          ownerKind: 'APPLICATION',
          ownerId: applicationId,
          purpose,
          id: { notIn: ids },
        },
        data: { ownerId: null },
      });
      for (const [position, id] of ids.entries()) {
        await tx.asset.update({
          where: { id },
          data: { ownerId: applicationId, purpose, position },
        });
      }
    }
  }

  private isBindable(asset: Asset, accountId: string, applicationId: string) {
    return (
      asset.ownerKind === 'APPLICATION' &&
      asset.uploadedById === accountId &&
      (asset.ownerId === null || asset.ownerId === applicationId) &&
      IMAGE_MIMES.has(asset.mime)
    );
  }

  /** Trưởng BQL and active admins holding Kiểm duyệt & Danh mục (UC-01 step 7, UC-34 BR-4). */
  private async moderators(
    tx: Prisma.TransactionClient,
    template: OutboxTemplate,
    shopName: string,
  ): Promise<OutboxRecipient[]> {
    const admins = await tx.account.findMany({
      where: {
        adminStatus: AdminStatus.ACTIVE,
        OR: [
          { accountType: AccountType.SUPER_ADMIN },
          {
            accountType: AccountType.ADMIN,
            adminGrants: { some: { permissionGroup: PermissionGroup.MODERATION_CATALOG } },
          },
        ],
      },
      select: { id: true },
    });
    const resubmit = template === 'NT-UC01-02';
    return admins.map((a) => ({
      userId: a.id,
      area: NotificationArea.ADMIN,
      template,
      title: resubmit ? 'Hồ sơ bán hàng được gửi lại' : 'Hồ sơ bán hàng mới chờ duyệt',
      body: resubmit
        ? `Xưởng ${shopName} vừa chỉnh sửa và gửi lại hồ sơ bán hàng.`
        : `Xưởng ${shopName} vừa gửi hồ sơ bán hàng và đang chờ duyệt.`,
    }));
  }

  /** Draft: keep whatever was typed; only values the column cannot hold are rejected. */
  private draftFields(dto: SellerApplicationDto): Partial<AppFields> {
    const fields: Partial<AppFields> = {};
    if (dto.shopName !== undefined) fields.shopName = dto.shopName.trim() || null;
    if (dto.proposedAddress !== undefined)
      fields.proposedAddress = dto.proposedAddress.trim() || null;
    if (dto.privatePhone !== undefined) fields.privatePhone = dto.privatePhone.trim() || null;
    if (dto.intro !== undefined) fields.intro = dto.intro.trim() || null;
    if (dto.startedYear !== undefined) {
      if (dto.startedYear !== null && (dto.startedYear < 0 || dto.startedYear > 9999)) {
        throw sellerAppError(SellerAppError.INVALID_INFO, { fields: { startedYear: 'invalid' } });
      }
      fields.startedYear = dto.startedYear;
    }
    return fields;
  }

  /** UC-01 Alt-05: every invalid field is reported at once so the form can mark them all. */
  private submitFields(dto: SellerApplicationDto): AppFields {
    const shopName = dto.shopName?.trim() ?? '';
    const proposedAddress = dto.proposedAddress?.trim() ?? '';
    const privatePhone = dto.privatePhone?.trim() ?? '';
    const intro = dto.intro?.trim() ?? '';
    const startedYear = dto.startedYear ?? null;
    const errors: Record<string, string> = {};

    if (!shopName) errors.shopName = 'required';
    if (!proposedAddress) errors.proposedAddress = 'required';
    if (!privatePhone) errors.privatePhone = 'required';
    else if (!VN_PHONE_PATTERN.test(privatePhone)) errors.privatePhone = 'invalid';
    if (
      startedYear !== null &&
      (startedYear < MIN_STARTED_YEAR || startedYear > new Date().getFullYear())
    ) {
      errors.startedYear = 'invalid';
    }
    if (Object.keys(errors).length) {
      throw sellerAppError(SellerAppError.INVALID_INFO, { fields: errors });
    }
    return { shopName, proposedAddress, privatePhone, startedYear, intro: intro || null };
  }

  private async toView(application: Application) {
    const assets = await this.prisma.asset.findMany({
      where: { ownerKind: 'APPLICATION', ownerId: application.id },
      orderBy: { position: 'asc' },
    });
    const showReason =
      application.status === ApplicationStatus.NEEDS_REVISION ||
      application.status === ApplicationStatus.REJECTED;
    return {
      id: application.id,
      status: application.status,
      revision: application.revision,
      shopName: application.shopName,
      proposedAddress: application.proposedAddress,
      startedYear: application.startedYear,
      privatePhone: application.privatePhone,
      intro: application.intro,
      decisionReason: showReason ? application.decisionReason : null,
      createdAt: application.createdAt,
      submittedAt: application.submittedAt,
      decidedAt: application.decidedAt,
      proofs: assets.filter((a) => a.purpose === PROOF).map((a) => this.assets.toView(a)),
      photos: assets.filter((a) => a.purpose === PHOTO).map((a) => this.assets.toView(a)),
    };
  }

  /** BR-1: only a buyer account sends an application; an artisan already has one approved. */
  private assertBuyer(user: AuthenticatedUser) {
    this.assertNotAdmin(user);
    if (user.accountType !== AccountType.BUYER) {
      throw sellerAppError(SellerAppError.ALREADY_SUBMITTED, {
        status: ApplicationStatus.APPROVED,
      });
    }
  }

  private assertNotAdmin(user: AuthenticatedUser) {
    if (user.accountType === AccountType.ADMIN || user.accountType === AccountType.SUPER_ADMIN) {
      throw new BusinessException(
        SysError.FORBIDDEN,
        'Tài khoản quản trị không gửi hồ sơ bán hàng.',
        HttpStatus.FORBIDDEN,
      );
    }
  }
}

function fieldOf(purpose: string) {
  return purpose === PROOF ? 'proofAssetIds' : 'photoAssetIds';
}

export type SellerApplicationView = Awaited<ReturnType<SellerApplicationService['getCurrent']>>;
