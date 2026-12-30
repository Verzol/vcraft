import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  Asset,
  CategoryStatus,
  Prisma,
  ProductVisibility,
  ShopStatus,
  VisitMode,
} from '@prisma/client';
import { isUUID } from 'class-validator';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { isVisitingOpen, visitingRelations } from '../village-map/visiting';
import { ListShopsQueryDto } from './dto/list-shops.dto';
import { SHOP_DELIVERY_METHODS } from './dto/update-shop.dto';

/** BR-12. */
const PAGE_SIZE = 12;
/** BR-1, BR-2: opened shops are public, paused ones included. */
const OPENED: ShopStatus[] = [ShopStatus.ACTIVE, ShopStatus.PAUSED];
const SLUG_PATTERN = /^[a-z0-9-]{1,180}$/;

const unavailable = () =>
  new BusinessException(
    'ERR-UC08-01',
    'Gian hàng này chưa mở hoặc không tồn tại.',
    HttpStatus.NOT_FOUND,
  );

/** UC-08: what guests and buyers see of a workshop. */
@Injectable()
export class ShopsService {
  private readonly logger = new Logger(ShopsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
  ) {}

  /** `GET /shops` (steps 1-3). Any unexpected failure is reported as ERR-UC08-02 (Alt-03). */
  async list(query: ListShopsQueryDto) {
    try {
      return await this.findPage(query);
    } catch (err) {
      this.logger.error('Loading the shop list failed', err instanceof Error ? err.stack : err);
      throw new BusinessException(
        'ERR-UC08-02',
        'Không tải được danh sách xưởng. Vui lòng thử lại.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /** `GET /shops/{slugOrId}` (step 4). A shop still being prepared exists only for its owner (BR-1). */
  async get(slugOrId: string, user: AuthenticatedUser | null) {
    const byId = isUUID(slugOrId);
    if (!byId && !SLUG_PATTERN.test(slugOrId)) throw unavailable();

    const now = new Date();
    const shop = await this.prisma.shop.findUnique({
      where: byId ? { id: slugOrId } : { slug: slugOrId },
      include: {
        ...visitingRelations(now),
        certificates: { orderBy: { updatedAt: 'asc' } },
        deliveryOptions: { where: { enabled: true } },
        products: {
          where: { visibility: ProductVisibility.PUBLISHED },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          include: { category: true },
        },
      },
    });
    const isOwner = !!shop && shop.ownerId === user?.id;
    if (!shop || (!isOwner && !OPENED.includes(shop.status))) throw unavailable();

    const [shopImages, certificateImages, productImages] = await Promise.all([
      this.imagesOf('SHOP', [shop.id]),
      this.imagesOf(
        'CERTIFICATE',
        shop.certificates.map((c) => c.id),
      ),
      this.imagesOf(
        'PRODUCT',
        shop.products.map((p) => p.id),
      ),
    ]);
    const avatar = shopImages.find((a) => a.purpose === 'AVATAR');
    const productImage = firstByOwner(productImages);

    // BR-3, BR-10: the shop's categories are those of its listed products.
    const categories = new Map(
      shop.products.flatMap(({ category }) =>
        category?.status === CategoryStatus.PUBLISHED ? [[category.id, category] as const] : [],
      ),
    );

    return {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      address: shop.address,
      status: shop.status,
      startedYear: shop.startedYear,
      story: shop.story,
      publicPhones: Array.isArray(shop.publicPhones)
        ? shop.publicPhones.filter((v): v is string => typeof v === 'string')
        : [],
      avatar: avatar ? this.toImage(avatar) : null,
      photos: shopImages.filter((a) => a.purpose === 'GALLERY').map((a) => this.toImage(a)),
      certificates: shop.certificates.map((c) => ({
        id: c.id,
        title: c.title,
        verification: c.verification,
        images: certificateImages.filter((a) => a.ownerId === c.id).map((a) => this.toImage(a)),
      })),
      // Same order as the UC-07 form and preview.
      deliveryOptions: SHOP_DELIVERY_METHODS.flatMap((method) => {
        const row = shop.deliveryOptions.find((o) => o.method === method);
        return row ? [{ method, fee: Number(row.fee) }] : [];
      }),
      isVisitingOpen: isVisitingOpen(shop, now),
      isOwner,
      categories: [...categories.values()]
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'))
        .map(({ id, name }) => ({ id, name })),
      products: shop.products.map((p) => {
        const image = productImage.get(p.id);
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          kind: p.kind,
          price: p.price === null ? null : Number(p.price),
          availableQty: p.availableQty,
          image: image ? this.toImage(image) : null,
        };
      }),
    };
  }

  private async findPage({
    q,
    categoryId,
    visiting,
    page = 1,
    limit = PAGE_SIZE,
  }: ListShopsQueryDto) {
    const now = new Date();
    const filters: Prisma.ShopWhereInput[] = [{ status: { in: OPENED } }];
    if (q) filters.push({ id: { in: await this.idsByName(q) } });
    if (categoryId) {
      filters.push({
        products: {
          some: {
            categoryId,
            visibility: ProductVisibility.PUBLISHED,
            category: { status: CategoryStatus.PUBLISHED },
          },
        },
      });
    }
    // Resolved to ids first so the total and the pages count only shops open at this moment.
    if (visiting === 'true') filters.push({ id: { in: await this.idsVisitingOpen(now) } });

    const where: Prisma.ShopWhereInput = { AND: filters };
    const [total, shops] = await Promise.all([
      this.prisma.shop.count({ where }),
      this.prisma.shop.findMany({
        where,
        orderBy: [{ firstOpenedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          slug: true,
          name: true,
          status: true,
          visitMode: true,
          ...visitingRelations(now),
        },
      }),
    ]);
    const avatars = firstByOwner(
      await this.imagesOf(
        'SHOP',
        shops.map((s) => s.id),
        'AVATAR',
      ),
    );

    return {
      items: shops.map((shop) => {
        const avatar = avatars.get(shop.id);
        return {
          id: shop.id,
          slug: shop.slug,
          name: shop.name,
          status: shop.status,
          avatar: avatar ? this.toImage(avatar) : null,
          isVisitingOpen: isVisitingOpen(shop, now),
        };
      }),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /** BR-8: case and Vietnamese accents are ignored; `%` and `_` match themselves. */
  private async idsByName(q: string): Promise<string[]> {
    const like = `%${q.replace(/[!%_]/g, (c) => `!${c}`)}%`;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM shops
      WHERE f_unaccent(lower(name)) LIKE f_unaccent(lower(${like})) ESCAPE '!'`;
    return rows.map((r) => r.id);
  }

  private async idsVisitingOpen(now: Date): Promise<string[]> {
    const shops = await this.prisma.shop.findMany({
      where: { status: { in: OPENED }, visitMode: { not: VisitMode.OFF } },
      select: { id: true, visitMode: true, ...visitingRelations(now) },
    });
    return shops.filter((shop) => isVisitingOpen(shop, now)).map((shop) => shop.id);
  }

  private async imagesOf(ownerKind: string, ownerIds: string[], purpose?: string) {
    if (!ownerIds.length) return [];
    return this.prisma.asset.findMany({
      where: { ownerKind, ownerId: { in: ownerIds }, ...(purpose ? { purpose } : {}) },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
  }

  /** Leaves out upload details such as the original file name. */
  private toImage(asset: Asset) {
    const { id, url, thumbnailUrl } = this.assets.toView(asset);
    return { id, url, thumbnailUrl };
  }
}

function firstByOwner(images: Asset[]): Map<string, Asset> {
  const first = new Map<string, Asset>();
  for (const image of images) {
    if (image.ownerId && !first.has(image.ownerId)) first.set(image.ownerId, image);
  }
  return first;
}
