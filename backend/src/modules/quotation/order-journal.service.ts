import { Inject, Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IStorageService, STORAGE_SERVICE } from '../../infrastructure/storage/storage.interface';
import { IMAGE_MIMES } from '../assets/asset.constants';
import { fail } from './rfq-errors';
import { requireBuyer } from './rfq-rules';

@Injectable()
export class OrderJournalService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: IStorageService,
  ) {}

  async read(user: AuthenticatedUser, orderId: string) {
    const buyerId = requireBuyer(user, '24-01');

    const result = await this.prisma
      .$transaction(
        async (tx) => {
          // One scoped lookup deliberately makes missing and unauthorized orders indistinguishable.
          const owned = await tx.order.findFirst({
            where: { id: orderId, kind: 'CUSTOM', buyerId },
            select: { id: true },
          });
          if (!owned) return null;

          const lots = await tx.lot.findMany({
            where: { orderId },
            select: {
              id: true,
              name: true,
              state: true,
              startDate: true,
              quantity: true,
              category: { select: { name: true } },
              steps: {
                select: { id: true, stepDate: true, title: true, body: true, isEdited: true },
                orderBy: [{ stepDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
              },
              corrections: {
                select: { body: true, createdAt: true },
                orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              },
            },
            orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
          });
          const stepIds = lots.flatMap((lot) => lot.steps.map((step) => step.id));
          const assets = stepIds.length
            ? await tx.asset.findMany({
                where: {
                  ownerKind: 'LOT_STEP',
                  purpose: 'GALLERY',
                  ownerId: { in: stepIds },
                  mime: { in: [...IMAGE_MIMES] },
                },
                select: { ownerId: true, objectKey: true, thumbnailKey: true },
                orderBy: [{ position: 'asc' }, { id: 'asc' }],
              })
            : [];
          const photos = new Map<string, { url: string; thumbnailUrl: string | null }[]>();
          for (const image of assets) {
            if (!image.ownerId) continue;
            const gallery = photos.get(image.ownerId) ?? [];
            gallery.push({
              url: this.storage.getPublicUrl(image.objectKey),
              thumbnailUrl: image.thumbnailKey
                ? this.storage.getPublicUrl(image.thumbnailKey)
                : null,
            });
            photos.set(image.ownerId, gallery);
          }
          return {
            lots: lots.map((lot) => ({
              id: lot.id,
              name: lot.name,
              categoryName: lot.category.name,
              state: lot.state,
              quantity: lot.quantity,
              startDate: lot.startDate.toISOString().slice(0, 10),
              steps: lot.steps.map((step) => ({
                title: step.title,
                body: step.body,
                stepDate: step.stepDate.toISOString().slice(0, 10),
                isEdited: step.isEdited,
                images: photos.get(step.id) ?? [],
              })),
              corrections:
                lot.state === 'SHIPPED'
                  ? lot.corrections.map(({ body, createdAt }) => ({ body, createdAt }))
                  : [],
            })),
          };
        },
        { isolationLevel: 'RepeatableRead' },
      )
      .catch(() => fail('24-02'));
    if (!result) fail('24-01');
    return result;
  }
}
