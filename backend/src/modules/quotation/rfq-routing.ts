import { Prisma } from '@prisma/client';
import { IMAGE_MIMES, MAX_ASSET_BYTES } from '../assets/asset.constants';
import { AssetsService } from '../assets/assets.service';
import type { EligibleShopsDto } from './dto/rfq.dto';
import { fail, invalid } from './rfq-errors';
import { vnDay } from './rfq-rules';

export async function nextRfqCode(tx: Prisma.TransactionClient, now: Date) {
  const prefix = `YC-${vnDay(now).slice(0, 4)}-`;
  // Serialize allocation, as in the ready-order module. Do not reuse the code of a sent RFQ.
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${'rfq-code:' + prefix}))`;
  const [last] = await tx.$queryRaw<{ sequence: number }[]>`
    SELECT COALESCE(MAX(substring(code from 9)::integer),0) AS sequence FROM rfqs
    WHERE code LIKE ${prefix + '%'} AND code ~ '^YC-[0-9]{4}-[0-9]+$'`;
  return prefix + String(last.sequence + 1).padStart(4, '0');
}

export async function sampleProduct(
  tx: Prisma.TransactionClient,
  assets: AssetsService,
  id: string,
  lock: boolean,
) {
  if (lock) await tx.$queryRaw`SELECT id FROM products WHERE id=${id}::uuid FOR SHARE`;
  const product = await tx.product.findUnique({
    where: { id },
    select: { id: true, name: true, shopId: true, visibility: true },
  });
  if (!product || product.visibility !== 'PUBLISHED') return null;
  const photo = await tx.asset.findFirst({
    where: { ownerKind: 'PRODUCT', ownerId: id, mime: { in: [...IMAGE_MIMES] } },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  });
  const view = photo && assets.toView(photo);
  return {
    shopId: product.shopId,
    snapshot: {
      productId: id,
      name: product.name,
      thumbnailUrl: view?.thumbnailUrl ?? view?.url ?? null,
    },
  };
}

// A preview never grants permission to send. Repeat the same selection in the write transaction.
export async function targets(
  tx: Prisma.TransactionClient,
  assets: AssetsService,
  buyerId: string,
  { categoryId, targetShopId, sampleProductId }: EligibleShopsDto,
  lock: boolean,
) {
  const sample = sampleProductId ? await sampleProduct(tx, assets, sampleProductId, lock) : null;
  if (sampleProductId && (!sample || (targetShopId && targetShopId !== sample.shopId)))
    fail('18-04');
  const destination = sample?.shopId ?? targetShopId;
  if (categoryId && destination) invalid('18-01', 'categoryId');
  if (categoryId) {
    if (lock) await tx.$queryRaw`SELECT id FROM categories WHERE id=${categoryId}::uuid FOR SHARE`;
    const category = await tx.category.findFirst({
      where: { id: categoryId, status: 'PUBLISHED' },
      select: { id: true },
    });
    if (!category) invalid('18-01', 'categoryId');
  }
  const active: Prisma.ShopWhereInput = {
    status: 'ACTIVE',
    acceptsRequests: true,
    ownerId: { not: buyerId },
    ...(destination ? { id: destination } : {}),
  };
  const list = (filter: Prisma.ShopWhereInput) =>
    tx.shop.findMany({
      where: { ...active, ...filter },
      select: { id: true, name: true, ownerId: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  if (lock) {
    // Lock all potentially addressed shops in stable order before checking current eligibility.
    const restriction = destination ? Prisma.sql`AND id=${destination}::uuid` : Prisma.empty;
    await tx.$queryRaw`SELECT id FROM shops WHERE status='ACTIVE' AND accepts_requests AND owner_id<>${buyerId}::uuid ${restriction} ORDER BY id FOR SHARE`;
  }
  const matching = await list(
    categoryId ? { products: { some: { visibility: 'PUBLISHED', categoryId } } } : {},
  );
  const fallbackRequired = !!categoryId && !matching.length;
  const shops = fallbackRequired ? await list({}) : matching;
  if (destination && !shops.length) fail('18-04');
  return { shops, fallbackRequired, sampleProductSnapshot: sample?.snapshot ?? null };
}

export async function attachSamples(
  tx: Prisma.TransactionClient,
  buyerId: string,
  rfqId: string,
  ids: string[] | undefined,
) {
  if (ids === undefined) return;
  const scope = { ownerKind: 'RFQ', purpose: 'SAMPLE', uploadedById: buyerId };
  await tx.asset.updateMany({
    where: { ...scope, ownerId: rfqId, id: { notIn: ids } },
    data: { ownerId: null },
  });
  // An atomic, conditional update also prevents two drafts claiming the same upload.
  for (const [position, id] of ids.entries()) {
    const result = await tx.asset.updateMany({
      where: {
        ...scope,
        id,
        OR: [{ ownerId: null }, { ownerId: rfqId }],
        mime: { in: [...IMAGE_MIMES] },
        size: { gt: 0, lte: MAX_ASSET_BYTES },
      },
      data: { ownerId: rfqId, position },
    });
    if (result.count !== 1) invalid('18-02', 'sampleAssetIds');
  }
}
