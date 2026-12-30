import { HttpStatus, Injectable } from '@nestjs/common';
import {
  Asset,
  CertificateVerification,
  DeliveryMethod,
  NotificationArea,
  PermissionGroup,
  Prisma,
  ProductKind,
  ProductVisibility,
  Shop,
  ShopChangeStatus,
} from '@prisma/client';
import { findAdminIdsWithPermission } from '../../common/auth/permissions';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IMAGE_MIMES } from '../assets/asset.constants';
import { AssetsService } from '../assets/assets.service';
import { ShopChangeRequestDto } from './dto/shop-change-request.dto';
import {
  CertificateInputDto,
  DeliveryOptionInputDto,
  SHOP_DELIVERY_METHODS,
  ShopDeliveryMethod,
  UpdateShopDto,
} from './dto/update-shop.dto';

/** UC-07 Data Fields (docs/brd/02-showcase/usecase.md). */
const MAX_NAME = 150;
const MAX_ADDRESS = 200;
const MAX_STORY = 2000;
const MIN_STARTED_YEAR = 1900;
const MAX_PUBLIC_PHONES = 3;
const MAX_PHOTOS = 10;
const MAX_CERTIFICATES = 5;
const MAX_CERTIFICATE_TITLE = 150;
const MAX_CERTIFICATE_IMAGES = 3;
const MAX_SHOP_DELIVERY_FEE = 1_000_000;
/** Alt-08: a rejected name/address change stays on the profile this long unless dismissed. */
const REJECTION_BANNER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Same 10-digit rule as the private phone in UC-01. */
const VN_PHONE_PATTERN = /^0\d{9}$/;

const AVATAR = 'AVATAR';
const GALLERY = 'GALLERY';

/**
 * Methods that checkout can sell with today (UC-31 offers PICKUP and SHOP_DELIVERY; GHN is a Should
 * not built yet). BR-6 counts only these, otherwise a shop with GHN alone would pass and still be
 * unable to take an order.
 */
const SELLABLE_METHODS: ReadonlySet<DeliveryMethod> = new Set([
  DeliveryMethod.PICKUP,
  DeliveryMethod.SHOP_DELIVERY,
]);

/** UC-07 Error Messages; texts match docs/design/error-codes.md. */
const ShopError = {
  INVALID_INFO: [
    'ERR-UC07-01',
    'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  INVALID_IMAGE: [
    'ERR-UC07-02',
    'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  CHANGE_PENDING: [
    'ERR-UC07-03',
    'Yêu cầu đổi tên hoặc địa chỉ trước đó đang chờ BQL duyệt. Vui lòng chờ kết quả.',
    HttpStatus.CONFLICT,
  ],
  NO_DELIVERY: [
    'ERR-UC07-04',
    'Gian hàng đang bán hàng có sẵn nên cần ít nhất một phương thức giao.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  FORBIDDEN: ['ERR-UC07-05', 'Bạn không có quyền thực hiện thao tác này.', HttpStatus.FORBIDDEN],
} as const;

const shopError = (
  [code, message, status]: (typeof ShopError)[keyof typeof ShopError],
  details?: Record<string, unknown>,
) => new BusinessException(code, message, status, details);

type Db = Prisma.TransactionClient | PrismaService;
type FieldErrors = Record<string, string>;

interface CertificatePlan {
  id?: string;
  title: string;
  assetIds: string[];
}

interface DeliveryPlan {
  method: ShopDeliveryMethod;
  enabled: boolean;
  /** undefined keeps the stored fee. */
  fee?: number;
}

/**
 * UC-07: the artisan's own shop profile. The shop is always looked up by `owner_id`, so an artisan can
 * only ever read or change their own shop (BR-1). Editing works in every shop status (BR-4).
 */
@Injectable()
export class SellerShopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly assets: AssetsService,
  ) {}

  /** `GET /seller/shop` (step 1). Fields prefilled at approval (UC-02 BR-4) come back as stored (BR-8). */
  async get(user: AuthenticatedUser) {
    const shop = await this.ownShop(this.prisma, user);
    return this.toView(shop.id);
  }

  /** `PATCH /seller/shop` (steps 2-5, Alt-01, Alt-02, Alt-05). One transaction: all or nothing. */
  async update(user: AuthenticatedUser, dto: UpdateShopDto) {
    const plan = this.validateUpdate(dto);

    const shopId = await this.prisma.$transaction(async (tx) => {
      const shop = await this.ownShop(tx, user);

      if (Object.keys(plan.shop).length) {
        await tx.shop.update({ where: { id: shop.id }, data: plan.shop });
      }
      if (dto.avatarAssetId !== undefined || dto.photoAssetIds !== undefined) {
        await this.saveShopImages(tx, user.id, shop.id, dto);
      }
      if (plan.certificates) {
        await this.saveCertificates(tx, user.id, shop.id, plan.certificates);
      }
      if (plan.delivery) {
        await this.saveDelivery(tx, shop.id, plan.delivery);
      }
      return shop.id;
    });

    return this.toView(shopId);
  }

  /**
   * `POST /seller/shop/change-requests` (Alt-03, Alt-04, UC-25 Alt-11). The public name, address and
   * pin stay as they are until UC-02 Alt-05 approves the request (BR-2).
   */
  async requestChange(user: AuthenticatedUser, dto: ShopChangeRequestDto) {
    const shopId = await this.prisma.$transaction(async (tx) => {
      const shop = await this.ownShop(tx, user);

      // BR-3: checked first, so a second request is refused whatever it contains (AC-05).
      const pending = await tx.shopChange.findFirst({
        where: { shopId: shop.id, status: ShopChangeStatus.PENDING },
        select: { id: true },
      });
      if (pending) throw shopError(ShopError.CHANGE_PENDING, { changeId: pending.id });

      const proposal = this.validateChange(shop, dto);

      let changeId: string;
      try {
        const change = await tx.shopChange.create({
          data: { shopId: shop.id, ...proposal },
          select: { id: true },
        });
        changeId = change.id;
      } catch (err) {
        // uq_shop_changes_pending_per_shop: a concurrent request was saved first.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw shopError(ShopError.CHANGE_PENDING);
        }
        throw err;
      }

      // NT-UC07-01 to Trưởng BQL and active admins holding Kiểm duyệt & Danh mục (Alt-03 step 2).
      // The target is the change request: the bell opens its detail in UC-02 Alt-05
      // (frontend notificationHref → /admin/moderation/shop-changes/{targetId}).
      const adminIds = await findAdminIdsWithPermission(tx, PermissionGroup.MODERATION_CATALOG);
      await this.outbox.emit(tx, {
        kind: 'SHOP_CHANGE_REQUESTED',
        subjectType: 'SHOP',
        subjectId: changeId,
        operationKey: `shop-change:${changeId}:requested`,
        actorId: user.id,
        beforeState: null,
        afterState: ShopChangeStatus.PENDING,
        recipients: adminIds.map((userId) => ({
          userId,
          area: NotificationArea.ADMIN,
          template: 'NT-UC07-01',
          title: 'Xưởng xin đổi thông tin',
          body: `Xưởng ${shop.name} xin đổi tên hoặc địa chỉ và đang chờ duyệt.`,
        })),
      });

      return shop.id;
    });

    return this.toView(shopId);
  }

  /**
   * `POST /seller/shop/change-requests/{id}/acknowledge` (Alt-08). Hides the rejection banner on every
   * device. Only a rejected request of the caller's own shop qualifies; repeating it is harmless.
   */
  async acknowledgeChange(user: AuthenticatedUser, changeId: string) {
    const shop = await this.ownShop(this.prisma, user);
    const { count } = await this.prisma.shopChange.updateMany({
      where: {
        id: changeId,
        shopId: shop.id,
        status: ShopChangeStatus.REJECTED,
        acknowledgedAt: null,
      },
      data: { acknowledgedAt: new Date() },
    });
    if (!count) {
      const exists = await this.prisma.shopChange.findFirst({
        where: { id: changeId, shopId: shop.id, status: ShopChangeStatus.REJECTED },
        select: { id: true },
      });
      // Another shop's request, or one that was not rejected: BR-1, Alt-06.
      if (!exists) throw shopError(ShopError.FORBIDDEN);
    }
    return this.toView(shop.id);
  }

  // ---------------------------------------------------------------------------------------------
  // Validation (Alt-01, Alt-02): every invalid field is reported at once so the form can mark them.
  // ---------------------------------------------------------------------------------------------

  private validateUpdate(dto: UpdateShopDto) {
    const errors: FieldErrors = {};
    const imageErrors: FieldErrors = {};
    const shop: Prisma.ShopUpdateInput = {};

    if (dto.story !== undefined) {
      const story = dto.story?.trim() ?? '';
      if (story.length > MAX_STORY) errors.story = 'tooLong';
      shop.story = story || null;
    }

    if (dto.startedYear !== undefined) {
      const year = dto.startedYear;
      if (year !== null && (year < MIN_STARTED_YEAR || year > new Date().getFullYear())) {
        errors.startedYear = 'invalid';
      }
      shop.startedYear = year;
    }

    // @IsOptional() lets null past the DTO type checks; lists and fees cannot be null.
    if (dto.publicPhones === null) errors.publicPhones = 'invalid';
    else if (dto.publicPhones !== undefined) {
      const phones = dto.publicPhones.map((p) => p.trim());
      if (phones.length > MAX_PUBLIC_PHONES) errors.publicPhones = 'tooMany';
      const seen = new Set<string>();
      phones.forEach((phone, i) => {
        if (!VN_PHONE_PATTERN.test(phone)) errors[`publicPhones.${i}`] = 'invalid';
        else if (seen.has(phone)) errors[`publicPhones.${i}`] = 'duplicate';
        seen.add(phone);
      });
      shop.publicPhones = phones;
    }

    if (dto.photoAssetIds === null) errors.photoAssetIds = 'invalid';
    else if (dto.photoAssetIds !== undefined && dto.photoAssetIds.length > MAX_PHOTOS) {
      imageErrors.photoAssetIds = 'tooMany';
    }

    if (dto.certificates === null) errors.certificates = 'invalid';
    const certificates =
      dto.certificates == null
        ? undefined
        : this.validateCertificates(dto.certificates, errors, imageErrors);
    if (dto.deliveryOptions === null) errors.deliveryOptions = 'invalid';
    const delivery =
      dto.deliveryOptions == null
        ? undefined
        : this.validateDelivery(dto.deliveryOptions, errors);

    if (Object.keys(errors).length) {
      throw shopError(ShopError.INVALID_INFO, { fields: errors });
    }
    if (Object.keys(imageErrors).length) {
      throw shopError(ShopError.INVALID_IMAGE, { fields: imageErrors });
    }
    return { shop, certificates, delivery };
  }

  private validateCertificates(
    input: CertificateInputDto[],
    errors: FieldErrors,
    imageErrors: FieldErrors,
  ): CertificatePlan[] {
    if (input.length > MAX_CERTIFICATES) errors.certificates = 'tooMany';
    const ids = input.flatMap((c) => (c.id ? [c.id] : []));
    if (new Set(ids).size !== ids.length) errors.certificates = 'duplicate';

    return input.map((cert, i) => {
      const title = cert.title.trim();
      if (!title) errors[`certificates.${i}.title`] = 'required';
      else if (title.length > MAX_CERTIFICATE_TITLE) errors[`certificates.${i}.title`] = 'tooLong';
      if (cert.assetIds.length === 0) errors[`certificates.${i}.assetIds`] = 'required';
      else if (cert.assetIds.length > MAX_CERTIFICATE_IMAGES) {
        imageErrors[`certificates.${i}.assetIds`] = 'tooMany';
      }
      return { id: cert.id, title, assetIds: cert.assetIds };
    });
  }

  private validateDelivery(input: DeliveryOptionInputDto[], errors: FieldErrors): DeliveryPlan[] {
    const methods = input.map((o) => o.method);
    if (new Set(methods).size !== methods.length) errors.deliveryOptions = 'duplicate';

    return input.map((option) => {
      if (option.method !== 'SHOP_DELIVERY') {
        // PICKUP is free; the GHN fee is quoted per route and weight, never stored per shop.
        return { method: option.method, enabled: option.enabled, fee: 0 };
      }
      const fee = option.fee;
      const feeValid = fee != null && fee >= 0 && fee <= MAX_SHOP_DELIVERY_FEE;
      if (fee !== undefined && !feeValid) errors['deliveryOptions.SHOP_DELIVERY.fee'] = 'invalid';
      if (option.enabled && fee === undefined) {
        errors['deliveryOptions.SHOP_DELIVERY.fee'] = 'required';
      }
      return { method: option.method, enabled: option.enabled, fee };
    });
  }

  private validateChange(shop: Shop, dto: ShopChangeRequestDto) {
    const errors: FieldErrors = {};
    const name = dto.proposedName?.trim();
    const address = dto.proposedAddress?.trim();

    if (name !== undefined) {
      if (!name) errors.proposedName = 'required';
      else if (name.length > MAX_NAME) errors.proposedName = 'tooLong';
    }
    if (address !== undefined) {
      if (!address) errors.proposedAddress = 'required';
      else if (address.length > MAX_ADDRESS) errors.proposedAddress = 'tooLong';
    }

    const nameChanged = !!name && name !== shop.name;
    const addressChanged = !!address && address !== shop.address;
    if (!errors.proposedName && !errors.proposedAddress && !nameChanged && !addressChanged) {
      errors.proposedName = 'unchanged';
    }

    // UC-25 Alt-11: a new address always carries the proposed pin.
    let latitude: number | null = null;
    let longitude: number | null = null;
    if (addressChanged) {
      const lat = dto.proposedLatitude;
      const lng = dto.proposedLongitude;
      if (lat == null || lat < -90 || lat > 90) errors.proposedLatitude = 'invalid';
      if (lng == null || lng < -180 || lng > 180) errors.proposedLongitude = 'invalid';
      latitude = lat ?? null;
      longitude = lng ?? null;
    }

    if (Object.keys(errors).length) {
      throw shopError(ShopError.INVALID_INFO, { fields: errors });
    }
    return {
      proposedName: nameChanged ? name : null,
      proposedAddress: addressChanged ? address : null,
      proposedLatitude: latitude === null ? null : new Prisma.Decimal(latitude.toFixed(6)),
      proposedLongitude: longitude === null ? null : new Prisma.Decimal(longitude.toFixed(6)),
    };
  }

  // ---------------------------------------------------------------------------------------------
  // Writes
  // ---------------------------------------------------------------------------------------------

  /** Avatar (0–1) and workshop photos (0–10), uploaded with ownerKind=SHOP (BR-7 thumbnails). */
  private async saveShopImages(
    tx: Prisma.TransactionClient,
    accountId: string,
    shopId: string,
    dto: UpdateShopDto,
  ) {
    const lists: [string, string, string[] | undefined][] = [
      [
        AVATAR,
        'avatarAssetId',
        dto.avatarAssetId === undefined ? undefined : dto.avatarAssetId ? [dto.avatarAssetId] : [],
      ],
      [GALLERY, 'photoAssetIds', dto.photoAssetIds],
    ];
    const requested = lists.flatMap(([, , ids]) => ids ?? []);
    if (new Set(requested).size !== requested.length) {
      throw shopError(ShopError.INVALID_IMAGE, { reason: 'DUPLICATE' });
    }
    const byId = await this.assetsById(tx, requested);

    for (const [, field, ids] of lists) {
      for (const id of ids ?? []) {
        const asset = byId.get(id);
        if (!asset || !isBindable(asset, 'SHOP', accountId, shopId)) {
          throw shopError(ShopError.INVALID_IMAGE, { fields: { [field]: 'invalid' }, assetId: id });
        }
      }
    }
    for (const [purpose, , ids] of lists) {
      if (ids !== undefined) await this.bindList(tx, 'SHOP', shopId, purpose, ids);
    }
  }

  /**
   * Replaces the certificate list. A changed title or image set resets the label to "Do xưởng cung
   * cấp" and bumps `version`, so an admin still looking at the old one gets ERR-UC02-02 (BR-9).
   */
  private async saveCertificates(
    tx: Prisma.TransactionClient,
    accountId: string,
    shopId: string,
    plan: CertificatePlan[],
  ) {
    const existing = await tx.certificate.findMany({ where: { shopId } });
    const existingIds = new Set(existing.map((c) => c.id));
    const unknown = plan.findIndex((c) => c.id && !existingIds.has(c.id));
    if (unknown >= 0) {
      throw shopError(ShopError.INVALID_INFO, {
        fields: { [`certificates.${unknown}.id`]: 'notFound' },
      });
    }

    const requested = plan.flatMap((c) => c.assetIds);
    if (new Set(requested).size !== requested.length) {
      throw shopError(ShopError.INVALID_IMAGE, { reason: 'DUPLICATE' });
    }
    const byId = await this.assetsById(tx, requested);
    plan.forEach((cert, i) => {
      for (const id of cert.assetIds) {
        const asset = byId.get(id);
        // A new certificate has no id yet, so only unattached uploads qualify.
        if (!asset || !isBindable(asset, 'CERTIFICATE', accountId, cert.id ?? null)) {
          throw shopError(ShopError.INVALID_IMAGE, {
            fields: { [`certificates.${i}.assetIds`]: 'invalid' },
            assetId: id,
          });
        }
      }
    });

    const keep = new Set(plan.flatMap((c) => (c.id ? [c.id] : [])));
    const removed = existing.filter((c) => !keep.has(c.id)).map((c) => c.id);
    if (removed.length) {
      await tx.asset.updateMany({
        where: { ownerKind: 'CERTIFICATE', ownerId: { in: removed } },
        data: { ownerId: null },
      });
      await tx.certificate.deleteMany({ where: { id: { in: removed } } });
    }

    const currentImages = await tx.asset.findMany({
      where: { ownerKind: 'CERTIFICATE', ownerId: { in: [...keep] } },
      orderBy: { position: 'asc' },
      select: { id: true, ownerId: true },
    });

    for (const cert of plan) {
      let certId = cert.id;
      if (!certId) {
        const created = await tx.certificate.create({
          data: { shopId, title: cert.title },
          select: { id: true },
        });
        certId = created.id;
      } else {
        const before = existing.find((c) => c.id === certId)!;
        const beforeImages = currentImages.filter((a) => a.ownerId === certId).map((a) => a.id);
        const changed = before.title !== cert.title || !sameSet(beforeImages, cert.assetIds);
        if (changed) {
          await tx.certificate.update({
            where: { id: certId },
            data: {
              title: cert.title,
              verification: CertificateVerification.SELF_PROVIDED,
              verifiedBy: null,
              verifiedAt: null,
              version: { increment: 1 },
            },
          });
        }
      }
      await this.bindList(tx, 'CERTIFICATE', certId, GALLERY, cert.assetIds);
    }
  }

  /** Upserts the three rows: a shop approved by UC-02 starts with none (UC-31 reads enabled rows). */
  private async saveDelivery(tx: Prisma.TransactionClient, shopId: string, plan: DeliveryPlan[]) {
    const stored = await tx.deliveryOption.findMany({ where: { shopId } });
    const finalEnabled = new Map<DeliveryMethod, boolean>(
      stored.map((row) => [row.method, row.enabled]),
    );
    for (const option of plan) finalEnabled.set(option.method as DeliveryMethod, option.enabled);

    const anySellable = [...finalEnabled].some(
      ([method, on]) => on && SELLABLE_METHODS.has(method),
    );
    if (!anySellable) {
      const readyListed = await tx.product.count({
        where: { shopId, kind: ProductKind.READY, visibility: ProductVisibility.PUBLISHED },
      });
      // BR-6, Alt-05: nothing is saved, the previous settings stay (AC-06).
      if (readyListed > 0) throw shopError(ShopError.NO_DELIVERY);
    }

    for (const option of plan) {
      const method = option.method as DeliveryMethod;
      const fee = option.fee === undefined ? undefined : BigInt(option.fee);
      await tx.deliveryOption.upsert({
        where: { shopId_method: { shopId, method } },
        create: { shopId, method, enabled: option.enabled, fee: fee ?? BigInt(0) },
        update: { enabled: option.enabled, ...(fee === undefined ? {} : { fee }) },
      });
    }
  }

  /** Attaches `ids` in list order; images dropped from the list are detached for the cleanup job. */
  private async bindList(
    tx: Prisma.TransactionClient,
    ownerKind: string,
    ownerId: string,
    purpose: string,
    ids: string[],
  ) {
    await tx.asset.updateMany({
      where: { ownerKind, ownerId, purpose, id: { notIn: ids } },
      data: { ownerId: null },
    });
    for (const [position, id] of ids.entries()) {
      await tx.asset.update({ where: { id }, data: { ownerId, purpose, position } });
    }
  }

  private async assetsById(tx: Prisma.TransactionClient, ids: string[]) {
    const found = ids.length ? await tx.asset.findMany({ where: { id: { in: ids } } }) : [];
    return new Map(found.map((a) => [a.id, a]));
  }

  // ---------------------------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------------------------

  /** BR-1, Alt-06: no shop for this account means no seller rights here. */
  private async ownShop(db: Db, user: AuthenticatedUser): Promise<Shop> {
    const shop = await db.shop.findUnique({ where: { ownerId: user.id } });
    if (!shop) throw shopError(ShopError.FORBIDDEN);
    return shop;
  }

  private async toView(shopId: string) {
    const shop = await this.prisma.shop.findUniqueOrThrow({
      where: { id: shopId },
      include: {
        certificates: { orderBy: { updatedAt: 'asc' } },
        deliveryOptions: true,
        shopChanges: { where: { status: ShopChangeStatus.PENDING }, take: 1 },
      },
    });
    const certIds = shop.certificates.map((c) => c.id);
    const [shopImages, certImages, readyListed, lastDecided] = await Promise.all([
      this.prisma.asset.findMany({
        where: { ownerKind: 'SHOP', ownerId: shopId },
        orderBy: { position: 'asc' },
      }),
      certIds.length
        ? this.prisma.asset.findMany({
            where: { ownerKind: 'CERTIFICATE', ownerId: { in: certIds } },
            orderBy: { position: 'asc' },
          })
        : Promise.resolve([] as Asset[]),
      this.prisma.product.count({
        where: { shopId, kind: ProductKind.READY, visibility: ProductVisibility.PUBLISHED },
      }),
      this.prisma.shopChange.findFirst({
        where: { shopId, status: { not: ShopChangeStatus.PENDING } },
        orderBy: { decidedAt: 'desc' },
      }),
    ]);

    const avatar = shopImages.find((a) => a.purpose === AVATAR);
    const pending = shop.shopChanges[0];
    // Alt-08: only the latest decision counts, so a later approval or a new request hides it.
    const rejected =
      !pending &&
      lastDecided?.status === ShopChangeStatus.REJECTED &&
      !lastDecided.acknowledgedAt &&
      lastDecided.decidedAt &&
      Date.now() - lastDecided.decidedAt.getTime() < REJECTION_BANNER_DAYS * DAY_MS
        ? lastDecided
        : null;
    return {
      id: shop.id,
      slug: shop.slug,
      status: shop.status,
      name: shop.name,
      address: shop.address,
      latitude: shop.latitude === null ? null : Number(shop.latitude),
      longitude: shop.longitude === null ? null : Number(shop.longitude),
      startedYear: shop.startedYear,
      story: shop.story,
      publicPhones: toPhones(shop.publicPhones),
      avatar: avatar ? this.assets.toView(avatar) : null,
      photos: shopImages.filter((a) => a.purpose === GALLERY).map((a) => this.assets.toView(a)),
      certificates: shop.certificates.map((c) => ({
        id: c.id,
        title: c.title,
        verification: c.verification,
        verifiedAt: c.verifiedAt,
        version: c.version,
        images: certImages.filter((a) => a.ownerId === c.id).map((a) => this.assets.toView(a)),
      })),
      // Every method is listed; a missing row reads as disabled (shops from UC-02 start with none).
      deliveryOptions: SHOP_DELIVERY_METHODS.map((method) => {
        const row = shop.deliveryOptions.find((o) => o.method === method);
        return { method, enabled: row?.enabled ?? false, fee: row ? Number(row.fee) : 0 };
      }),
      /** BR-6 hint for the form: switching every method off would be refused. */
      hasListedReadyProducts: readyListed > 0,
      pendingChange: pending
        ? {
            id: pending.id,
            proposedName: pending.proposedName,
            proposedAddress: pending.proposedAddress,
            proposedLatitude:
              pending.proposedLatitude === null ? null : Number(pending.proposedLatitude),
            proposedLongitude:
              pending.proposedLongitude === null ? null : Number(pending.proposedLongitude),
            createdAt: pending.createdAt,
          }
        : null,
      lastRejectedChange: rejected
        ? {
            id: rejected.id,
            proposedName: rejected.proposedName,
            proposedAddress: rejected.proposedAddress,
            proposedLatitude:
              rejected.proposedLatitude === null ? null : Number(rejected.proposedLatitude),
            proposedLongitude:
              rejected.proposedLongitude === null ? null : Number(rejected.proposedLongitude),
            reason: rejected.reason,
            decidedAt: rejected.decidedAt,
          }
        : null,
    };
  }
}

/** An image the caller may attach: uploaded by them and unattached, or already on this owner. */
function isBindable(asset: Asset, ownerKind: string, accountId: string, ownerId: string | null) {
  if (asset.ownerKind !== ownerKind || !IMAGE_MIMES.has(asset.mime)) return false;
  if (asset.ownerId === null) return asset.uploadedById === accountId;
  return ownerId !== null && asset.ownerId === ownerId;
}

function sameSet(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function toPhones(value: Prisma.JsonValue): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export type SellerShopView = Awaited<ReturnType<SellerShopService['get']>>;
