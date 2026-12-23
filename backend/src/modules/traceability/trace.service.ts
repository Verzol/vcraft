import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IStorageService, STORAGE_SERVICE } from '../../infrastructure/storage/storage.interface';
import { IMAGE_MIMES } from '../assets/asset.constants';
import { PublicTrace, TraceImage } from './dto/trace.dto';

function notFound() {
  return new BusinessException(
    'ERR-UC17-01',
    'Không tìm thấy lô này. Vui lòng kiểm tra lại mã QR.',
    HttpStatus.NOT_FOUND,
  );
}

async function readTrace(tx: Prisma.TransactionClient, qrToken: string) {
  const where = { qrToken };
  // Check visibility before reading any journal text. Only the product FK can
  // point at a product; a custom order's RFQ sample is never a trace source.
  const gate = await tx.lot.findUnique({
    where,
    select: {
      shop: { select: { status: true } },
      product: { select: { visibility: true } },
      state: true,
    },
  });
  if (!gate) throw notFound();
  if (gate.shop.status === 'PREPARING') {
    throw new BusinessException(
      'ERR-UC17-02',
      'Xưởng đang chuẩn bị. Thông tin nguồn gốc sẽ hiển thị sau khi xưởng mở gian hàng.',
      HttpStatus.NOT_FOUND,
    );
  }

  const published = gate.product?.visibility === 'PUBLISHED';
  const lot = await tx.lot.findUniqueOrThrow({
    where,
    select: {
      code: true,
      startDate: true,
      quantity: true,
      reopenedAt: true,
      name: !gate.product,
      category: !gate.product && { select: { name: true } },
      product: !!gate.product && { select: { name: true, slug: published } },
      shop: { select: { id: true, name: true, slug: true, story: true } },
      steps: {
        select: { id: true, title: true, body: true, stepDate: true, isEdited: true },
        orderBy: [{ stepDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      },
      corrections: gate.state === 'SHIPPED' && {
        select: { body: true, createdAt: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      },
    },
  });
  const assets = await tx.asset.findMany({
    where: {
      mime: { in: [...IMAGE_MIMES] },
      OR: [
        { ownerKind: 'SHOP', purpose: 'AVATAR', ownerId: lot.shop.id },
        { ownerKind: 'LOT_STEP', purpose: 'GALLERY', ownerId: { in: lot.steps.map((s) => s.id) } },
      ],
    },
    select: { ownerKind: true, ownerId: true, objectKey: true, thumbnailKey: true },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  });
  return { lot, assets, published, state: gate.state };
}

@Injectable()
export class TraceService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: IStorageService,
  ) {}

  async detail(qrToken: string): Promise<PublicTrace> {
    if (!qrToken || qrToken.length > 64 || qrToken.includes('\0')) throw notFound();
    try {
      const { lot, assets, published, state } = await this.prisma.$transaction(
        (tx) => readTrace(tx, qrToken),
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
      );

      let avatar: TraceImage | null = null;
      const photos = new Map<string, TraceImage[]>();
      for (const asset of assets) {
        if (!asset.ownerId) continue;
        const image = {
          url: this.storage.getPublicUrl(asset.objectKey),
          thumbnailUrl: asset.thumbnailKey ? this.storage.getPublicUrl(asset.thumbnailKey) : null,
        };
        if (asset.ownerKind === 'SHOP') {
          avatar ??= image;
        } else {
          const gallery = photos.get(asset.ownerId) ?? [];
          gallery.push(image);
          photos.set(asset.ownerId, gallery);
        }
      }

      // Build an explicit public projection. IDs are only used to join photos.
      const { product, shop } = lot;
      return {
        code: lot.code,
        state,
        quantity: lot.quantity,
        startDate: lot.startDate.toISOString().slice(0, 10),
        reopenedAt: lot.reopenedAt,
        source: product
          ? { kind: 'PRODUCT', name: product.name, slug: published ? product.slug : null }
          : { kind: 'CUSTOM_ORDER', name: lot.name, categoryName: lot.category.name },
        shop: { name: shop.name, slug: shop.slug, story: shop.story, avatar },
        steps: lot.steps.map((step) => ({
          title: step.title,
          body: step.body,
          stepDate: step.stepDate.toISOString().slice(0, 10),
          isEdited: step.isEdited,
          images: photos.get(step.id) ?? [],
        })),
        corrections:
          state === 'SHIPPED'
            ? lot.corrections.map(({ body, createdAt }) => ({ body, createdAt }))
            : [],
      };
    } catch (error) {
      if (error instanceof BusinessException) throw error;
      throw new BusinessException(
        'ERR-UC17-03',
        'Trang chưa tải xong. Vui lòng thử lại.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
