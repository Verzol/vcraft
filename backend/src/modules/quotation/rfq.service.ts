import { Injectable } from '@nestjs/common';
import { Prisma, Rfq } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import type { EligibleShopsDto, SaveRfqDto } from './dto/rfq.dto';
import { fail, invalid, RfqErrorCode } from './rfq-errors';
import { notice, RfqEvents } from './rfq-events';
import { attachSamples, nextRfqCode, sampleProduct, targets } from './rfq-routing';
import { deadlineFor, formatDate, requestValues, requireBuyer } from './rfq-rules';

function result({ id, code, status }: Rfq) {
  return { id, code, status };
}

@Injectable()
export class RfqService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
    private readonly events: RfqEvents,
  ) {}

  private async owned(
    tx: Prisma.TransactionClient,
    id: string,
    buyerId: string,
    code: RfqErrorCode = '18-07',
  ) {
    await this.prisma.lockRowsByIds(tx, 'rfqs', [id]);
    const row = await tx.rfq.findFirst({ where: { id, buyerId } });
    if (!row) fail(code);
    return row;
  }

  async eligible(user: AuthenticatedUser, query: EligibleShopsDto) {
    const buyerId = requireBuyer(user, '18-07');
    const resolved = await this.prisma.$transaction((tx) =>
      targets(tx, this.assets, buyerId, query, false),
    );
    return { ...resolved, shops: resolved.shops.map(({ id, name }) => ({ id, name })) };
  }

  async save(user: AuthenticatedUser, dto: SaveRfqDto, id?: string) {
    const buyerId = requireBuyer(user, '18-07');
    const saved = await this.prisma.$transaction(async (tx) => {
      const previous = id ? await this.owned(tx, id, buyerId) : null;
      if (previous && previous.status !== 'DRAFT') fail('18-07');
      const now = new Date();
      const { recipientSnapshot: address, ...values } = requestValues(dto, previous, now);
      const recipientSnapshot = address ? { ...address, fullName: user.fullName } : Prisma.DbNull;
      const resolved =
        dto.status === 'SENT'
          ? await targets(
              tx,
              this.assets,
              buyerId,
              {
                targetShopId: values.targetShopId ?? undefined,
                categoryId: values.categoryId ?? undefined,
                sampleProductId: values.sampleProductId ?? undefined,
              },
              true,
            )
          : null;
      if (resolved?.fallbackRequired && resolved.shops.length && dto.confirmBroadcast !== true)
        invalid('18-01', 'confirmBroadcast');
      const sending = !!resolved?.shops.length;
      const data: Prisma.RfqUncheckedUpdateInput = {
        ...values,
        recipientSnapshot,
        sampleProductSnapshot: Prisma.DbNull,
        status: sending ? 'SENT' : 'DRAFT',
        firstSentAt: sending ? now : null,
      };
      if (values.sampleProductId) {
        if (resolved?.sampleProductSnapshot) {
          data.targetShopId = resolved.shops[0].id;
          data.sampleProductSnapshot = resolved.sampleProductSnapshot;
        } else if (
          previous?.sampleProductId === values.sampleProductId &&
          previous.sampleProductSnapshot
        ) {
          data.targetShopId = previous.targetShopId;
          data.sampleProductSnapshot = previous.sampleProductSnapshot;
        } else {
          const product = await sampleProduct(tx, this.assets, values.sampleProductId, false);
          if (!product) fail('18-04');
          data.targetShopId = product.shopId;
          data.sampleProductSnapshot = product.snapshot;
        }
      }
      if (
        !resolved &&
        values.targetShopId &&
        !(await tx.shop.count({ where: { id: values.targetShopId } }))
      )
        invalid('18-01', 'targetShopId');
      if (
        !resolved &&
        values.categoryId &&
        !(await tx.category.count({ where: { id: values.categoryId } }))
      )
        invalid('18-01', 'categoryId');
      const rfq = previous
        ? await tx.rfq.update({ where: { id: previous.id }, data })
        : await tx.rfq.create({
            data: {
              ...values,
              buyerId,
              code: await nextRfqCode(tx, now),
              targetShopId: typeof data.targetShopId === 'string' ? data.targetShopId : null,
              recipientSnapshot,
              sampleProductSnapshot: data.sampleProductSnapshot,
              status: sending ? 'SENT' : 'DRAFT',
              firstSentAt: sending ? now : null,
            },
          });
      await attachSamples(tx, buyerId, rfq.id, dto.sampleAssetIds);
      if (!previous || sending)
        await this.events.record(
          tx,
          rfq,
          buyerId,
          sending ? 'SENT' : 'DRAFT_CREATED',
          previous?.status ?? null,
        );
      if (resolved && sending && rfq.deadline) {
        await tx.invitation.createMany({
          data: resolved.shops.map((shop) => ({ rfqId: rfq.id, shopId: shop.id })),
        });
        const source = resolved.sampleProductSnapshot
          ? `Từ sản phẩm ${resolved.sampleProductSnapshot.name}`
          : rfq.source === 'DIRECT_SHOP'
            ? 'Gửi riêng cho xưởng bạn'
            : 'Yêu cầu gửi chung';
        const body = `${source}: cần ${rfq.quantity} ${rfq.unit}. Hạn: ${formatDate(rfq.deadline)}.`;
        await this.events.emit(
          tx,
          rfq,
          buyerId,
          'RFQ_SENT',
          resolved.shops.map((shop) =>
            notice(shop.ownerId, 'SELLER', 'NT-UC18-01', 'Có yêu cầu báo giá mới', body),
          ),
          '',
          previous?.status ?? 'DRAFT',
        );
      }
      return result(rfq);
    });
    // Alt-09 must commit the draft first. Throwing inside the transaction would lose the buyer's input.
    if (dto.status === 'SENT' && saved.status === 'DRAFT') fail('18-05', { draftId: saved.id });
    return saved;
  }

  async remove(user: AuthenticatedUser, id: string) {
    const buyerId = requireBuyer(user, '18-07');
    await this.prisma.$transaction(async (tx) => {
      const rfq = await this.owned(tx, id, buyerId);
      if (rfq.status !== 'DRAFT') fail('18-07');
      await tx.asset.updateMany({
        where: { ownerKind: 'RFQ', ownerId: id, uploadedById: buyerId },
        data: { ownerId: null },
      });
      await tx.rfq.delete({ where: { id } });
    });
  }

  clone(user: AuthenticatedUser, id: string) {
    const buyerId = requireBuyer(user, '18-07');
    return this.prisma.$transaction(
      async (tx) => {
        const row = await this.owned(tx, id, buyerId);
        const cancelledOrder =
          row.status === 'ACCEPTED' &&
          (await tx.order.findFirst({
            where: { rfqId: id, kind: 'CUSTOM', state: 'CANCELLED', buyerId },
            select: { id: true },
          }));
        if (!cancelledOrder && row.status !== 'EXPIRED' && row.status !== 'CANCELLED')
          fail('18-07');
        const {
          source,
          targetShopId,
          sampleProductId,
          categoryId,
          specifications,
          quantity,
          unit,
          deliveryMethod,
          desiredDate,
        } = row;
        const draft = await tx.rfq.create({
          data: {
            buyerId,
            code: await nextRfqCode(tx, new Date()),
            source,
            targetShopId,
            sampleProductId,
            categoryId,
            specifications,
            quantity,
            unit,
            deliveryMethod,
            desiredDate,
            sampleProductSnapshot: row.sampleProductSnapshot ?? Prisma.DbNull,
            recipientSnapshot: row.recipientSnapshot ?? Prisma.DbNull,
          },
        });
        const samples = await tx.asset.findMany({
          where: { ownerKind: 'RFQ', ownerId: id, purpose: 'SAMPLE', uploadedById: buyerId },
          orderBy: { position: 'asc' },
        });
        for (const sample of samples) {
          await this.assets.copyToOwner(
            sample,
            { ownerKind: 'RFQ', ownerId: draft.id, purpose: 'SAMPLE', position: sample.position },
            tx,
          );
        }
        await this.events.record(tx, draft, buyerId, 'DRAFT_CREATED', null);
        return result(draft);
      },
      { timeout: 30000 },
    );
  }

  extend(user: AuthenticatedUser, id: string, day: string) {
    const buyerId = requireBuyer(user, '18-07');
    return this.prisma.$transaction(async (tx) => {
      const previous = await this.owned(tx, id, buyerId);
      if (
        previous.source === 'BROADCAST_CATEGORY' ||
        previous.status !== 'EXPIRED' ||
        previous.expiredReason !== 'RESPONSE_TIMEOUT' ||
        previous.extensionCount !== 0 ||
        !previous.targetShopId
      )
        fail('18-06');
      await tx.$queryRaw`SELECT id FROM shops WHERE id=${previous.targetShopId}::uuid FOR SHARE`;
      const invitation = await tx.invitation.findFirst({
        where: {
          rfqId: id,
          shopId: previous.targetShopId,
          status: 'PENDING',
          shop: { status: 'ACTIVE', acceptsRequests: true },
        },
        include: { shop: { select: { ownerId: true } } },
      });
      if (!invitation) fail('18-06');
      const deadline = deadlineFor(day, new Date(), 30);
      const rfq = await tx.rfq.update({
        where: { id },
        data: { status: 'SENT', expiredReason: null, extensionCount: 1, deadline },
      });
      await tx.invitation.update({ where: { id: invitation.id }, data: { remindedAt: null } });
      await this.events.record(tx, rfq, buyerId, 'EXTENDED', previous.status);
      await this.events.emit(
        tx,
        rfq,
        buyerId,
        'RFQ_EXTENDED',
        [
          notice(
            invitation.shop.ownerId,
            'SELLER',
            'NT-UC18-05',
            'Yêu cầu báo giá được gia hạn',
            `Yêu cầu ${rfq.code} được gia hạn đến ${formatDate(deadline)}. Hãy phản hồi trước hạn.`,
          ),
        ],
        '',
        previous.status,
      );
      return result(rfq);
    });
  }

  cancel(user: AuthenticatedUser, id: string, reason?: string) {
    const buyerId = requireBuyer(user, '23-03');
    return this.prisma.$transaction(async (tx) => {
      const previous = await this.owned(tx, id, buyerId, '23-03');
      if (previous.status === 'ACCEPTED') fail('23-01');
      if (previous.status !== 'SENT' && previous.status !== 'RECEIVING_QUOTES') fail('23-02');
      const now = new Date();
      if (
        previous.deadline &&
        previous.deadline <= now &&
        !(await tx.quote.count({
          where: { invitation: { rfqId: id }, status: 'VALID', validUntil: { gt: now } },
        }))
      )
        fail('23-02');
      const quoted = await tx.invitation.findMany({
        where: { rfqId: id, status: 'QUOTED' },
        select: { shop: { select: { ownerId: true } } },
      });
      const cancelReason = reason?.trim() || null;
      const rfq = await tx.rfq.update({
        where: { id },
        data: { status: 'CANCELLED', cancelReason },
      });
      await tx.quote.updateMany({
        where: { invitation: { rfqId: id }, status: { in: ['VALID', 'EXPIRED'] } },
        data: { status: 'CLOSED' },
      });
      await tx.invitation.updateMany({
        where: { rfqId: id, updateRequestStatus: 'PENDING' },
        data: { updateRequestStatus: 'EXPIRED' },
      });
      await this.events.record(tx, rfq, buyerId, 'CANCELLED', previous.status, cancelReason);
      await this.events.emit(
        tx,
        rfq,
        buyerId,
        'RFQ_CANCELLED',
        quoted.map(({ shop }) =>
          notice(
            shop.ownerId,
            'SELLER',
            'NT-UC23-01',
            'Yêu cầu báo giá đã bị hủy',
            `Buyer đã hủy yêu cầu ${rfq.code}. Báo giá của bạn đã đóng.`,
          ),
        ),
        '',
        previous.status,
      );
      return result(rfq);
    });
  }
}
