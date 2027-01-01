import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CategoryStatus,
  DeliveryMethod,
  Prisma,
  Product,
  ProductKind,
  ProductVisibility,
  Shop,
} from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { containsPattern } from '../../common/utils/like';
import { slugify } from '../../common/utils/slug';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import {
  CreateProductDto,
  ListSellerProductsQueryDto,
  UpdateProductDto,
} from './dto/seller-product.dto';
import { assetsById, bindList, isBindable } from './owned-images';
import { SELLABLE_METHODS } from './seller-shop.service';
import { firstByOwner, pageInfo } from './shops.service';

/** UC-09 Data Fields (docs/brd/02-showcase/usecase.md). */
const MAX_NAME = 150;
const MAX_DESCRIPTION = 2000;
const MAX_IMAGES = 10;
/** PostgreSQL INT, the column type of quantity, weight and size. */
const MAX_INT = 2_147_483_647;
/** BR-14. */
const PAGE_SIZE = 20;

const PRODUCT = 'PRODUCT';
const GALLERY = 'GALLERY';

/** UC-09 Error Messages; texts match docs/design/error-codes.md. */
const ProductError = {
  INVALID_INFO: [
    'ERR-UC09-01',
    'Thông tin sản phẩm chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  INVALID_IMAGE: [
    'ERR-UC09-02',
    'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB, tối đa 10 ảnh.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  NOT_DELETABLE: [
    'ERR-UC09-04',
    'Chỉ xóa được sản phẩm nháp chưa có lô. Hãy dùng Ẩn để gỡ sản phẩm khỏi sàn.',
    HttpStatus.CONFLICT,
  ],
  FORBIDDEN: ['ERR-UC09-05', 'Bạn không có quyền thực hiện thao tác này.', HttpStatus.FORBIDDEN],
  KIND_LOCKED: [
    'ERR-UC09-07',
    'Sản phẩm có sẵn đã từng hiển thị không đổi sang chỉ nhận đặt riêng được. Hãy ẩn sản phẩm này và tạo sản phẩm mới.',
    HttpStatus.CONFLICT,
  ],
  NO_DELIVERY: [
    'ERR-UC09-08',
    'Gian hàng cần ít nhất một phương thức giao để bán sản phẩm có sẵn. Vui lòng bật ở mục Phương thức giao.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  STOCK_CHANGED: [
    SysError.CONFLICT,
    'Dữ liệu vừa được thay đổi bởi thao tác khác. Vui lòng tải lại và thử lại.',
    HttpStatus.CONFLICT,
  ],
} as const;

const productError = (
  [code, message, status]: (typeof ProductError)[keyof typeof ProductError],
  details?: Record<string, unknown>,
) => new BusinessException(code, message, status, details);

/** BR-6: key in `details.missing` and its name in the ERR-UC09-03 message. */
const MISSING_LABEL = {
  category: 'phân loại',
  description: 'mô tả',
  images: 'ảnh sản phẩm',
  price: 'giá',
  availableQty: 'số lượng còn bán',
  weightGram: 'cân nặng',
  dimensions: 'kích thước đóng gói',
} as const;
type MissingKey = keyof typeof MISSING_LABEL;

type Db = Prisma.TransactionClient | PrismaService;
type FieldErrors = Record<string, string>;

const PACKAGE_FIELDS = ['weightGram', 'lengthCm', 'widthCm', 'heightCm'] as const;

/** The product as it will be stored; `availableQty: null` means the artisan left it empty. */
interface Draft {
  name: string;
  kind: ProductKind;
  categoryId: string | null;
  description: string | null;
  price: number | null;
  availableQty: number | null;
  weightGram: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  visibility: ProductVisibility;
}

/**
 * UC-09: an artisan manages the products of their own shop (BR-8).
 * Row locks are always taken in the order product, category, shop, slug. Checkout (UC-31) and RFQ
 * (UC-18) also lock products before shops, so they cannot deadlock with a product edit.
 */
@Injectable()
export class SellerProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
  ) {}

  /** `GET /seller/products` (BR-14). */
  async list(
    user: AuthenticatedUser,
    { q, visibility, page = 1, limit = PAGE_SIZE }: ListSellerProductsQueryDto,
  ) {
    const shop = await this.ownShop(this.prisma, user);
    const where: Prisma.ProductWhereInput = {
      shopId: shop.id,
      ...(visibility ? { visibility } : {}),
      ...(q ? { id: { in: await this.idsByName(shop.id, q) } } : {}),
    };
    const [total, products] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { category: { select: { id: true, name: true } } },
      }),
    ]);
    const images = firstByOwner(await this.imagesOf(products.map((p) => p.id)));
    return {
      items: products.map((p) => {
        const asset = images.get(p.id);
        const image = asset ? this.assets.toView(asset) : null;
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          kind: p.kind,
          price: p.price === null ? null : Number(p.price),
          availableQty: p.availableQty,
          visibility: p.visibility,
          category: p.category,
          image: image
            ? { id: image.id, url: image.url, thumbnailUrl: image.thumbnailUrl } // BR-9
            : null,
        };
      }),
      ...pageInfo(page, limit, total),
      shopStatus: shop.status,
    };
  }

  /** `GET /seller/products/{id}` (Alt-04). */
  async get(user: AuthenticatedUser, id: string) {
    const shop = await this.ownShop(this.prisma, user);
    return this.toView(shop, id);
  }

  /** `POST /seller/products` (Main Flow steps 2-6). */
  async create(user: AuthenticatedUser, dto: CreateProductDto) {
    const { shop, id } = await this.prisma.$transaction(async (tx) => {
      const shop = await this.ownShop(tx, user);
      const next = await this.prepare(tx, null, dto);
      const images = dto.imageAssetIds ?? [];
      await this.assertImages(tx, user.id, null, images);
      if (next.visibility === ProductVisibility.PUBLISHED) {
        await this.assertPublishable(tx, shop.id, next, images.length, true);
      }

      const created = await tx.product.create({
        data: { ...toRow(next), shopId: shop.id, slug: await this.freeSlug(tx, next.name) },
        select: { id: true },
      });
      await bindList(tx, PRODUCT, created.id, GALLERY, images);
      return { shop, id: created.id };
    });
    return this.toView(shop, id);
  }

  /** `PATCH /seller/products/{id}` (step 6, Alt-04, 05, 06, 11). All or nothing. */
  async update(user: AuthenticatedUser, id: string, dto: UpdateProductDto) {
    const shop = await this.prisma.$transaction(async (tx) => {
      const shop = await this.ownShop(tx, user);
      const current = await this.lockOwn(tx, shop.id, id);
      const next = await this.prepare(tx, current, dto);
      if (dto.imageAssetIds) await this.assertImages(tx, user.id, id, dto.imageAssetIds);
      if (next.visibility === ProductVisibility.PUBLISHED) {
        const imageCount =
          dto.imageAssetIds?.length ??
          (await tx.asset.count({ where: { ownerKind: PRODUCT, ownerId: id, purpose: GALLERY } }));
        await this.assertPublishable(tx, shop.id, next, imageCount, !isOnSale(current));
      }

      // BR-15: a link that may have been shared never changes.
      const renamed = next.name !== current.name && !current.everPublished;
      await tx.product.update({
        where: { id },
        data: {
          ...toRow(next),
          ...(renamed ? { slug: await this.freeSlug(tx, next.name, id) } : {}),
        },
      });
      if (dto.imageAssetIds) await bindList(tx, PRODUCT, id, GALLERY, dto.imageAssetIds);
      return shop;
    });
    return this.toView(shop, id);
  }

  /** `DELETE /seller/products/{id}` (Alt-07, Alt-08). */
  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const shop = await this.ownShop(tx, user);
      // Inserting a lot needs a key lock on the product, so no lot can slip in after the count.
      const product = await this.lockOwn(tx, shop.id, id);
      if (
        product.visibility !== ProductVisibility.DRAFT ||
        product.everPublished ||
        (await tx.lot.count({ where: { productId: id } })) > 0
      ) {
        throw productError(ProductError.NOT_DELETABLE);
      }
      // Files are only detached: `assets.delete-orphans` removes them (docs/conventions.md).
      await tx.asset.updateMany({
        where: { ownerKind: PRODUCT, ownerId: id },
        data: { ownerId: null },
      });
      await tx.product.delete({ where: { id } });
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Rules
  // ---------------------------------------------------------------------------------------------

  /** Merges `dto` into the stored product and checks it (Alt-01, Alt-02, Alt-12, Alt-14). */
  private async prepare(
    tx: Prisma.TransactionClient,
    current: Product | null,
    dto: UpdateProductDto,
  ): Promise<Draft> {
    const errors: FieldErrors = {};

    const kind = dto.kind ?? current?.kind;
    if (!kind || dto.kind === null) errors.kind = 'required';
    if (
      current?.everPublished &&
      current.kind === ProductKind.READY &&
      kind === ProductKind.CUSTOM_ONLY
    ) {
      throw productError(ProductError.KIND_LOCKED); // BR-10
    }

    const name = dto.name === undefined ? (current?.name ?? '') : cleanText(dto.name);
    if (!name) errors.name = 'required';
    else if (name.length > MAX_NAME) errors.name = 'tooLong';

    const description =
      dto.description === undefined
        ? (current?.description ?? null)
        : cleanText(dto.description) || null;
    if (description && description.length > MAX_DESCRIPTION) errors.description = 'tooLong';

    const visibility = dto.visibility ?? current?.visibility ?? ProductVisibility.DRAFT;
    if (
      dto.visibility === null ||
      !canMove(current?.visibility ?? ProductVisibility.DRAFT, visibility)
    ) {
      errors.visibility = 'invalid'; // BR-1
    }

    const next: Draft = {
      name,
      kind: kind ?? ProductKind.READY,
      categoryId: dto.categoryId === undefined ? (current?.categoryId ?? null) : dto.categoryId,
      description,
      price: null,
      availableQty: null,
      weightGram: null,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      visibility,
    };

    // BR-11: a custom-only product has none of these, whatever the request carries.
    if (next.kind === ProductKind.READY) {
      const wasReady = current?.kind === ProductKind.READY ? current : null;
      const storedPrice = wasReady?.price == null ? null : Number(wasReady.price);
      next.price = dto.price === undefined ? storedPrice : dto.price;
      if (!isWholeBetween(next.price, 1, Number.MAX_SAFE_INTEGER)) errors.price = 'invalid';

      next.availableQty =
        dto.availableQty === undefined ? (wasReady?.availableQty ?? null) : dto.availableQty;
      if (!isWholeBetween(next.availableQty, 0, MAX_INT)) errors.availableQty = 'invalid';

      for (const field of PACKAGE_FIELDS) {
        const value = dto[field];
        next[field] = value === undefined ? (wasReady?.[field] ?? null) : value;
        if (!isWholeBetween(next[field], 1, MAX_INT)) errors[field] = 'invalid';
      }
      if (wasReady && dto.availableQty !== undefined && dto.expectedAvailableQty == null) {
        errors.expectedAvailableQty = 'required';
      }
    }

    // A category hidden after it was chosen may stay on a draft; choosing one needs it listed.
    if (next.categoryId && next.categoryId !== current?.categoryId) {
      if (!(await this.isListedCategory(tx, next.categoryId))) errors.categoryId = 'invalid';
    }
    if (dto.imageAssetIds === null) errors.imageAssetIds = 'invalid';

    if (Object.keys(errors).length) {
      throw productError(ProductError.INVALID_INFO, { fields: errors });
    }
    // BR-13: the row is locked, so a checkout is either already counted here or waits for this save.
    if (
      current?.kind === ProductKind.READY &&
      next.kind === ProductKind.READY &&
      dto.availableQty !== undefined &&
      dto.expectedAvailableQty !== current.availableQty
    ) {
      throw productError(ProductError.STOCK_CHANGED, { availableQty: current.availableQty });
    }
    return next;
  }

  /** Alt-02: at most 10 distinct images, each uploaded by this artisan or already on the product. */
  private async assertImages(
    tx: Prisma.TransactionClient,
    accountId: string,
    productId: string | null,
    ids: string[],
  ) {
    const fail = (reason: string, assetId?: string) =>
      productError(ProductError.INVALID_IMAGE, {
        fields: { imageAssetIds: reason },
        ...(assetId ? { assetId } : {}),
      });
    if (ids.length > MAX_IMAGES) throw fail('tooMany');
    if (new Set(ids).size !== ids.length) throw fail('duplicate');
    const byId = await assetsById(tx, ids);
    for (const id of ids) {
      const asset = byId.get(id);
      if (!asset || !isBindable(asset, PRODUCT, accountId, productId)) throw fail('invalid', id);
    }
  }

  /** BR-6 (Alt-03), then BR-12 when the product is about to go on sale (Alt-13). */
  private async assertPublishable(
    tx: Prisma.TransactionClient,
    shopId: string,
    next: Draft,
    imageCount: number,
    entersSale: boolean,
  ) {
    const missing: MissingKey[] = [];
    if (!next.categoryId || !(await this.isListedCategory(tx, next.categoryId))) {
      missing.push('category');
    }
    if (!next.description) missing.push('description');
    if (imageCount === 0) missing.push('images');

    let enabled: DeliveryMethod[] = [];
    if (next.kind === ProductKind.READY) {
      // UC-07 takes the same lock before it switches delivery methods off.
      if (entersSale) {
        await tx.$queryRaw`SELECT id FROM shops WHERE id = ${shopId}::uuid FOR NO KEY UPDATE`;
      }
      const options = await tx.deliveryOption.findMany({ where: { shopId, enabled: true } });
      enabled = options.map((o) => o.method);
      if (next.price === null) missing.push('price');
      if (next.availableQty === null) missing.push('availableQty');
      if (enabled.includes(DeliveryMethod.GHN)) {
        if (next.weightGram === null) missing.push('weightGram');
        if (next.lengthCm === null || next.widthCm === null || next.heightCm === null) {
          missing.push('dimensions');
        }
      }
    }

    if (missing.length) {
      throw new BusinessException(
        'ERR-UC09-03',
        `Chưa thể hiển thị. Vui lòng bổ sung: ${missing.map((k) => MISSING_LABEL[k]).join(', ')}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        { missing },
      );
    }
    if (
      entersSale &&
      next.kind === ProductKind.READY &&
      !enabled.some((m) => SELLABLE_METHODS.has(m))
    ) {
      throw productError(ProductError.NO_DELIVERY);
    }
  }

  /** UC-12 BR-4. The shared lock keeps an admin from hiding the category before this commits. */
  private async isListedCategory(tx: Prisma.TransactionClient, id: string): Promise<boolean> {
    await tx.$queryRaw`SELECT id FROM categories WHERE id = ${id}::uuid FOR SHARE`;
    const category = await tx.category.findUnique({ where: { id }, select: { status: true } });
    return category?.status === CategoryStatus.PUBLISHED;
  }

  /** BR-15: `ten-san-pham`, then `ten-san-pham-2`, … One allocation at a time, slugs are unique. */
  private async freeSlug(tx: Prisma.TransactionClient, name: string, ownId?: string) {
    const base = slugify(name) || 'san-pham';
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext('product-slug'))`;
    const rows = await tx.product.findMany({
      where: { slug: { startsWith: base }, ...(ownId ? { id: { not: ownId } } : {}) },
      select: { slug: true },
    });
    const taken = new Set(rows.map((r) => r.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    return slug;
  }

  // ---------------------------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------------------------

  private async ownShop(db: Db, user: AuthenticatedUser): Promise<Shop> {
    const shop = await db.shop.findUnique({ where: { ownerId: user.id } });
    if (!shop) throw productError(ProductError.FORBIDDEN);
    return shop;
  }

  /** BR-8, Alt-09: another shop's product and an unknown id look the same. */
  private async lockOwn(tx: Prisma.TransactionClient, shopId: string, id: string) {
    await tx.$queryRaw`
      SELECT id FROM products WHERE id = ${id}::uuid AND shop_id = ${shopId}::uuid FOR UPDATE`;
    const product = await tx.product.findFirst({ where: { id, shopId } });
    if (!product) throw productError(ProductError.FORBIDDEN);
    return product;
  }

  /** BR-14: case and Vietnamese accents are ignored. */
  private async idsByName(shopId: string, q: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM products
      WHERE shop_id = ${shopId}::uuid
        AND f_unaccent(lower(name)) LIKE f_unaccent(lower(${containsPattern(q)})) ESCAPE '!'`;
    return rows.map((r) => r.id);
  }

  private async imagesOf(productIds: string[]) {
    if (!productIds.length) return [];
    return this.prisma.asset.findMany({
      where: { ownerKind: PRODUCT, ownerId: { in: productIds } },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
  }

  private async toView(shop: Shop, id: string) {
    const [product, images] = await Promise.all([
      this.prisma.product.findFirst({
        where: { id, shopId: shop.id },
        include: { category: { select: { id: true, name: true, status: true } } },
      }),
      this.imagesOf([id]),
    ]);
    if (!product) throw productError(ProductError.FORBIDDEN);
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      kind: product.kind,
      categoryId: product.categoryId,
      category: product.category,
      description: product.description,
      price: product.price === null ? null : Number(product.price),
      availableQty: product.availableQty,
      weightGram: product.weightGram,
      lengthCm: product.lengthCm,
      widthCm: product.widthCm,
      heightCm: product.heightCm,
      visibility: product.visibility,
      everPublished: product.everPublished,
      images: images.map((a) => this.assets.toView(a)),
      shopStatus: shop.status,
      createdAt: product.createdAt,
    };
  }
}

/** PostgreSQL text cannot hold NUL; NFC keeps names searchable whatever the keyboard sent. */
function cleanText(value: string | null): string {
  return (value ?? '').replaceAll('\0', '').normalize('NFC').trim();
}

/** Empty is fine here: BR-6 decides what a listed product needs. */
function isWholeBetween(value: number | null, min: number, max: number): boolean {
  return value === null || (Number.isSafeInteger(value) && value >= min && value <= max);
}

/** BR-1: Nháp → Hiển thị ↔ Ẩn, never back to Nháp. */
function canMove(from: ProductVisibility, to: ProductVisibility): boolean {
  if (from === to) return true;
  return from === ProductVisibility.DRAFT
    ? to === ProductVisibility.PUBLISHED
    : to !== ProductVisibility.DRAFT;
}

function isOnSale(p: Product): boolean {
  return p.kind === ProductKind.READY && p.visibility === ProductVisibility.PUBLISHED;
}

function toRow({ price, availableQty, ...rest }: Draft) {
  return {
    ...rest,
    price: price === null ? null : BigInt(price),
    availableQty: availableQty ?? 0, // the column is NOT NULL
    ...(rest.visibility === ProductVisibility.PUBLISHED ? { everPublished: true } : {}),
  };
}
