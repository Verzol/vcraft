import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IMAGE_MIMES, MAX_ASSET_BYTES } from '../assets/asset.constants';
import { CreateCorrectionDto, CreateStepDto, UpdateStepDto } from './dto/logbook.dto';
import {
  correctionBody,
  invalidImages,
  logbookDenied,
  missingImages,
  requireState,
  stepFields,
} from './logbook-rules';
import { lockLot } from './lot-rules';

type Actor = Pick<AuthenticatedUser, 'accountType' | 'id' | 'shopId'>;
type Tx = Prisma.TransactionClient;
type LockedLot = Awaited<ReturnType<typeof lockLot>>;
const idOnly = { id: true } as const;

async function requireStep(tx: Tx, lotId: string, id: string) {
  const step = await tx.lotStep.findFirst({ where: { lotId, id }, select: idOnly });
  if (!step) throw logbookDenied();
}

// Validate first, then repeat the same conditions at claim time. A different
// lot can race for the same unattached upload despite the lock on this lot.
async function availableImages(tx: Tx, actorId: string, ids: string[], stepId?: string) {
  const scope: Prisma.AssetWhereInput = {
    ownerKind: 'LOT_STEP',
    purpose: 'GALLERY',
    uploadedById: actorId,
    mime: { in: [...IMAGE_MIMES] },
    size: { gte: 1, lte: MAX_ASSET_BYTES },
    thumbnailKey: { not: null },
    ...(stepId ? { OR: [{ ownerId: null }, { ownerId: stepId }] } : { ownerId: null }),
  };
  const found = await tx.asset.findMany({ where: { ...scope, id: { in: ids } }, select: idOnly });
  if (found.length !== ids.length) throw invalidImages();
  return scope;
}

async function claimImages(tx: Tx, ownerId: string, ids: string[], scope: Prisma.AssetWhereInput) {
  // Acquire rows in one stable order, independent of the gallery display order.
  for (const id of [...ids].sort()) {
    const result = await tx.asset.updateMany({
      where: { ...scope, id },
      data: { ownerId, position: ids.indexOf(id) },
    });
    if (result.count !== 1) throw invalidImages();
  }
}

async function releaseImages(tx: Tx, ownerId: string, keep?: string[]) {
  await tx.asset.updateMany({
    where: { ownerKind: 'LOT_STEP', ownerId, ...(keep ? { id: { notIn: keep } } : {}) },
    data: { ownerId: null },
  });
}

@Injectable()
export class LogbookService {
  constructor(private readonly prisma: PrismaService) {}

  private async write<T>(
    actor: Actor,
    id: string,
    action: 'step' | 'correction',
    run: (tx: Tx, lot: LockedLot) => Promise<T>,
  ) {
    const { shopId } = actor;
    if (actor.accountType !== 'ARTISAN' || !shopId) throw logbookDenied();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const lot = await lockLot(tx, shopId, id, logbookDenied);
        requireState(lot.state, action);
        return run(tx, lot);
      });
    } catch (error) {
      if (error instanceof BusinessException) throw error;
      throw new BusinessException(
        'ERR-UC15-05',
        'Chưa lưu thành công. Hệ thống vẫn giữ dữ liệu bạn nhập, vui lòng thử lại.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  createStep(actor: Actor, lotId: string, dto: CreateStepDto) {
    return this.write(actor, lotId, 'step', async (tx, lot) => {
      const { imageIds, ...fields } = stepFields(dto, lot.startDate, true);
      const scope = await availableImages(tx, actor.id, imageIds);
      const step = await tx.lotStep.create({
        data: { lotId, ...fields, isEdited: lot.everCompleted },
        select: idOnly,
      });
      await claimImages(tx, step.id, imageIds, scope);
      return step;
    });
  }

  updateStep(actor: Actor, lotId: string, stepId: string, dto: UpdateStepDto) {
    return this.write(actor, lotId, 'step', async (tx, lot) => {
      await requireStep(tx, lotId, stepId);
      const { imageIds, ...fields } = stepFields(dto, lot.startDate, false);
      if (imageIds) {
        const scope = await availableImages(tx, actor.id, imageIds, stepId);
        await claimImages(tx, stepId, imageIds, scope);
        await releaseImages(tx, stepId, imageIds);
      } else {
        const count = await tx.asset.count({ where: { ownerKind: 'LOT_STEP', ownerId: stepId } });
        if (!count) throw missingImages();
        if (count > 10) throw invalidImages();
      }
      return tx.lotStep.update({
        where: { id: stepId, lotId },
        data: { ...fields, isEdited: lot.everCompleted },
        select: idOnly,
      });
    });
  }

  deleteStep(actor: Actor, lotId: string, stepId: string) {
    return this.write(actor, lotId, 'step', async (tx) => {
      await requireStep(tx, lotId, stepId);
      await releaseImages(tx, stepId);
      await tx.lotStep.delete({ where: { id: stepId, lotId }, select: idOnly });
    });
  }

  addCorrection(actor: Actor, lotId: string, dto: CreateCorrectionDto) {
    return this.write(actor, lotId, 'correction', async (tx) =>
      tx.correction.create({
        data: { lotId, body: correctionBody(dto.body) },
        select: idOnly,
      }),
    );
  }
}
