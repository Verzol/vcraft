import { Asset, Prisma } from '@prisma/client';
import { IMAGE_MIMES } from '../assets/asset.constants';

/** Attaching uploaded images to a shop, certificate (UC-07) or product (UC-09). */

export async function assetsById(tx: Prisma.TransactionClient, ids: string[]) {
  const found = ids.length ? await tx.asset.findMany({ where: { id: { in: ids } } }) : [];
  return new Map(found.map((a) => [a.id, a]));
}

/** An image the caller may attach: uploaded by them and unattached, or already on this owner. */
export function isBindable(
  asset: Asset,
  ownerKind: string,
  accountId: string,
  ownerId: string | null,
) {
  if (asset.ownerKind !== ownerKind || !IMAGE_MIMES.has(asset.mime)) return false;
  if (asset.ownerId === null) return asset.uploadedById === accountId;
  return ownerId !== null && asset.ownerId === ownerId;
}

/** Attaches `ids` in list order; images dropped from the list are detached for the cleanup job. */
export async function bindList(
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
