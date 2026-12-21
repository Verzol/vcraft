import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LotState, Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IStorageService, STORAGE_SERVICE } from '../../infrastructure/storage/storage.interface';
import { CreateLotDto, ListLotsQueryDto, LotQrQueryDto, UpdateLotDto } from './dto/lot.dto';
import { canExportQr, checkQrAction, encodeQr, qrDenied } from './lot-qr';
import {
  badSource,
  createFields,
  denied,
  invalid,
  lockLot,
  nextLotCode,
  patchFields,
  publishedCategory,
  requireEditable,
} from './lot-rules';

const label = { id: true, name: true } as const;
const orderLabel = { id: true, code: true } as const;
const summary = {
  id: true,
  code: true,
  name: true,
  quantity: true,
  startDate: true,
  state: true,
  createdAt: true,
  productId: true,
  orderId: true,
  categoryId: true,
  product: { select: label },
  order: { select: orderLabel },
  category: { select: label },
} satisfies Prisma.LotSelect;
const detail = {
  ...summary,
  shop: { select: { status: true } },
  description: true,
  qrToken: true,
  everCompleted: true,
  reopenedAt: true,
  listOnProduct: true,
  steps: {
    select: { id: true, title: true, body: true, stepDate: true, isEdited: true, createdAt: true },
    orderBy: [{ stepDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
  },
  corrections: {
    select: { id: true, stepId: true, body: true, createdAt: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.LotSelect;
type LotDetail = Prisma.LotGetPayload<{ select: typeof detail }>;

function serialize<T extends { startDate: Date }>(lot: T) {
  return { ...lot, startDate: lot.startDate.toISOString().slice(0, 10) };
}

async function creationSources(tx: Prisma.TransactionClient, shopId: string) {
  const products = await tx.product.findMany({
    where: { shopId },
    select: { ...label, visibility: true, category: { select: label } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const orders = await tx.order.findMany({
    where: { shopId, kind: 'CUSTOM', state: 'IN_PRODUCTION' },
    select: orderLabel,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return { products, orders };
}

// The picker is only a snapshot. Hold a shared lock through insert so a
// concurrent change cannot invalidate the selected source or category.
async function resolveSource(tx: Prisma.TransactionClient, shopId: string, dto: CreateLotDto) {
  if (dto.productId) {
    const [product] = await tx.$queryRaw<{ categoryId: string | null }[]>`
      SELECT category_id AS "categoryId" FROM products
      WHERE id=${dto.productId}::uuid AND shop_id=${shopId}::uuid FOR SHARE
    `;
    if (!product) throw badSource();
    if (!product.categoryId)
      throw new BusinessException(
        'ERR-UC14-09',
        'Sản phẩm chưa có phân loại. Vui lòng bổ sung phân loại cho sản phẩm trước khi tạo lô, hoặc liên hệ BQL nếu chưa có phân loại nào để chọn.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    return { productId: dto.productId, categoryId: product.categoryId };
  }
  if (!dto.orderId || !dto.categoryId) throw invalid('orderId', 'categoryId');
  const [order] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM orders WHERE id=${dto.orderId}::uuid AND shop_id=${shopId}::uuid
      AND kind='CUSTOM' AND state='IN_PRODUCTION' FOR SHARE
  `;
  if (!order) throw badSource();
  return { orderId: order.id, categoryId: await publishedCategory(tx, dto.categoryId) };
}

@Injectable()
export class LotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(STORAGE_SERVICE) private readonly storage: IStorageService,
  ) {}

  async list(shopId: string, query: ListLotsQueryDto) {
    const { page = 1, limit = 20, state, source, productId, orderId } = query;
    if (
      (productId && orderId) ||
      (source === 'PRODUCT' && orderId) ||
      (source === 'CUSTOM_ORDER' && productId)
    )
      throw invalid('productId', 'orderId');
    const where: Prisma.LotWhereInput = { shopId };
    if (state) where.state = state;
    if (productId) where.productId = productId;
    else if (source === 'PRODUCT') where.productId = { not: null };
    if (orderId) where.orderId = orderId;
    else if (source === 'CUSTOM_ORDER') where.orderId = { not: null };
    return this.prisma.$transaction(
      async (tx) => {
        const total = await tx.lot.count({ where });
        const rows = await tx.lot.findMany({
          where,
          select: summary,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        });
        return {
          items: rows.map(serialize),
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
          ...(query.includeSources === 'true'
            ? { sources: await creationSources(tx, shopId) }
            : {}),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async create(shopId: string, dto: CreateLotDto) {
    const data = createFields(dto);
    const lot = await this.prisma.$transaction(async (tx) => {
      const source = await resolveSource(tx, shopId, dto);
      const code = await nextLotCode(tx);
      return tx.lot.create({
        data: {
          shopId,
          ...source,
          ...data,
          code,
          qrToken: randomBytes(24).toString('hex'),
          state: 'IN_PROGRESS',
        },
        select: detail,
      });
    });
    // QR is a projection of the persisted token, never a prerequisite for commit.
    return this.withQr(lot, []);
  }

  async detail(shopId: string, id: string) {
    // Keep the ordered steps and their gallery rows in the same snapshot.
    const { lot, images } = await this.prisma.$transaction(
      async (tx) => {
        const lot = await tx.lot.findFirst({ where: { id, shopId }, select: detail });
        if (!lot) throw denied();
        const images = lot.steps.length
          ? await tx.asset.findMany({
              where: { ownerKind: 'LOT_STEP', ownerId: { in: lot.steps.map((step) => step.id) } },
              select: { id: true, ownerId: true, objectKey: true, thumbnailKey: true },
              orderBy: [{ position: 'asc' }, { id: 'asc' }],
            })
          : [];
        return { lot, images };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return this.withQr(lot, images);
  }

  private qrUrl(token: string) {
    const base = this.config
      .get<string>('PUBLIC_WEB_URL', 'http://localhost:3000')
      .replace(/\/+$/, '');
    return `${base}/trace/${token}`;
  }

  async qr(shopId: string, id: string, query: LotQrQueryDto) {
    const lot = await this.prisma.lot.findFirst({
      where: { id, shopId },
      select: {
        code: true,
        state: true,
        quantity: true,
        qrToken: true,
        product: { select: { name: true } },
        order: { select: { code: true } },
        shop: { select: { name: true, status: true } },
      },
    });
    if (!lot) throw qrDenied();
    const count = checkQrAction(lot.state, query);
    const qrUrl = this.qrUrl(lot.qrToken);
    let qrDataUrl: string;
    try {
      qrDataUrl = await encodeQr(qrUrl);
    } catch {
      throw new BusinessException(
        'ERR-UC16-03',
        'Chưa tải hoặc in mã QR thành công. Vui lòng thử lại.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return {
      code: lot.code,
      state: lot.state,
      quantity: lot.quantity,
      productName: lot.product?.name ?? null,
      orderCode: lot.order?.code ?? null,
      shopName: lot.shop.name,
      shopStatus: lot.shop.status,
      canExport: canExportQr(lot.state),
      qrUrl,
      qrDataUrl,
      ...(count === undefined ? {} : { count }),
    };
  }

  private async withQr(
    { shop, ...lot }: LotDetail,
    images: {
      id: string;
      ownerId: string | null;
      objectKey: string;
      thumbnailKey: string | null;
    }[],
  ) {
    const qrUrl = this.qrUrl(lot.qrToken);
    const byStep = new Map<string, { id: string; url: string; thumbnailUrl: string | null }[]>();
    for (const image of images) {
      if (!image.ownerId) continue;
      const urls = byStep.get(image.ownerId) ?? [];
      urls.push({
        id: image.id,
        url: this.storage.getPublicUrl(image.objectKey),
        thumbnailUrl: image.thumbnailKey ? this.storage.getPublicUrl(image.thumbnailKey) : null,
      });
      byStep.set(image.ownerId, urls);
    }
    const steps = lot.steps.map((step) => ({
      ...step,
      stepDate: step.stepDate.toISOString().slice(0, 10),
      images: byStep.get(step.id) ?? [],
    }));
    const data = {
      ...serialize(lot),
      qrUrl,
      steps,
      shopStatus: shop.status,
      canExport: canExportQr(lot.state),
    };
    try {
      const qrDataUrl = await encodeQr(qrUrl);
      return { ...data, qrDataUrl };
    } catch {
      throw new BusinessException(
        'ERR-UC14-06',
        'Chưa sinh mã QR thành công. Vui lòng thử lại.',
        HttpStatus.INTERNAL_SERVER_ERROR,
        { lot: { ...data, qrDataUrl: null } },
      );
    }
  }

  async update(shopId: string, id: string, dto: UpdateLotDto) {
    return this.prisma.$transaction(async (tx) => {
      const lot = await lockLot(tx, shopId, id);
      requireEditable(lot.state);
      const data: Prisma.LotUncheckedUpdateInput = patchFields(dto);
      if (dto.categoryId !== undefined) {
        if (lot.productId) throw invalid('categoryId');
        // Keep the current category even if it has since been hidden by an admin.
        if (dto.categoryId !== lot.categoryId)
          data.categoryId = await publishedCategory(tx, dto.categoryId);
      }
      if (dto.listOnProduct !== undefined && !lot.productId) throw invalid('listOnProduct');
      if (data.startDate instanceof Date) {
        const earliest = await tx.lotStep.findFirst({
          where: { lotId: id },
          orderBy: { stepDate: 'asc' },
          select: { stepDate: true },
        });
        if (earliest && data.startDate > earliest.stepDate) throw invalid('startDate');
      }
      return serialize(
        await tx.lot.update({
          where: { id, shopId },
          data,
          select: { ...summary, description: true, listOnProduct: true },
        }),
      );
    });
  }

  async transition(shopId: string, id: string, state: LotState) {
    return this.prisma.$transaction(async (tx) => {
      const lot = await lockLot(tx, shopId, id);
      // Only the lot and its steps matter here, not the order's current state.
      if (lot.state === 'SHIPPED') requireEditable(lot.state);
      const data: Prisma.LotUpdateInput = { state };
      if (lot.state === 'IN_PROGRESS' && state === 'COMPLETED') {
        const step = await tx.lotStep.findFirst({ where: { lotId: id }, select: { id: true } });
        if (!step)
          throw new BusinessException(
            'ERR-UC14-03',
            'Lô chưa có mốc sản xuất nào. Hãy thêm ít nhất một mốc trước khi hoàn thành.',
          );
        data.everCompleted = true;
      } else if (lot.state === 'COMPLETED' && state === 'IN_PROGRESS') {
        data.reopenedAt = new Date();
      } else if (lot.state !== 'COMPLETED' || state !== 'SHIPPED') {
        throw invalid('state');
      }
      return tx.lot.update({
        where: { id, shopId },
        data,
        select: { id: true, state: true, everCompleted: true, reopenedAt: true },
      });
    });
  }
}
