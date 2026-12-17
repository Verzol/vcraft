import { Injectable } from '@nestjs/common';
import type { DeclineReason, Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { DeclineDto, SubmitQuoteDto } from './dto/rfq.dto';
import { fail } from './rfq-errors';
import { notice, RfqEvents } from './rfq-events';
import { RfqReadService } from './rfq-read.service';
import {
  DAY,
  declineValues,
  formatDate,
  quoteValues,
  quoteView,
  receiving,
  requireBuyer,
  requireShop,
  updateOpen,
} from './rfq-rules';

const reasons: Record<DeclineReason, string> = {
  CANNOT_MAKE_DESIGN: 'Không làm được mẫu này',
  INSUFFICIENT_CAPACITY: 'Không đủ năng lực cho số lượng',
  TIGHT_DEADLINE: 'Không kịp thời gian',
  OTHER: 'Khác',
};

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: RfqEvents,
    private readonly reads: RfqReadService,
  ) {}

  private async locked(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string) {
    const shopId = requireShop(user, '19-05');
    const ref = await tx.invitation.findFirst({
      where: { shopId, id },
      select: { id: true, rfqId: true },
    });
    if (!ref) fail('19-05');
    await this.prisma.lockRowsByIds(tx, 'rfqs', [ref.rfqId]);
    await tx.$queryRaw`SELECT id FROM shops WHERE id=${shopId}::uuid FOR SHARE`;
    const row = await tx.invitation.findFirst({
      where: { id: ref.id, shopId, shop: { ownerId: user.id } },
      include: {
        rfq: true,
        shop: { select: { status: true, name: true } },
        quotes: { orderBy: { revision: 'desc' }, take: 1 },
      },
    });
    if (!row) fail('19-05');
    return row;
  }

  submit(user: AuthenticatedUser, id: string, dto: SubmitQuoteDto) {
    return this.prisma.$transaction(async (tx) => {
      const row = await this.locked(tx, user, id);
      const {
        rfq,
        shop,
        quotes: [latest],
      } = row;
      const now = new Date();
      const requested = updateOpen(row, now);
      if (
        dto.revision !== undefined &&
        (row.updateRequestStatus === 'EXPIRED' ||
          row.updateRequestStatus === 'REJECTED' ||
          (row.updateRequestStatus === 'PENDING' && !requested))
      )
        fail('19-06');
      if (rfq.status === 'ACCEPTED' || rfq.status === 'CANCELLED')
        fail(requested ? '19-06' : '19-02');
      if (row.status === 'DECLINED' || dto.revision !== latest?.revision) fail('19-04');
      if (!requested && !receiving(rfq, now)) fail('19-02');
      if (shop.status !== 'ACTIVE') fail('19-03');
      const values = quoteValues(dto, rfq.deliveryMethod, now);
      if (latest) await tx.quote.update({ where: { id: latest.id }, data: { status: 'CLOSED' } });
      const quote = await tx.quote.create({
        data: { invitationId: row.id, revision: (latest?.revision ?? 0) + 1, ...values },
      });
      await tx.invitation.update({
        where: { id: row.id },
        data: {
          status: 'QUOTED',
          ...(requested ? { updateRequestStatus: 'FULFILLED' as const } : {}),
        },
      });
      const current =
        rfq.status === 'RECEIVING_QUOTES'
          ? rfq
          : await tx.rfq.update({
              where: { id: rfq.id },
              data: { status: 'RECEIVING_QUOTES', expiredReason: null },
            });
      if (current.status !== rfq.status) {
        await this.events.record(
          tx,
          current,
          user.id,
          requested ? 'REOPENED' : 'FIRST_QUOTE',
          rfq.status,
        );
      }
      const { amount } = quoteView(quote, rfq.quantity);
      const prefix = `Xưởng ${shop.name}`;
      const validUntil = formatDate(quote.validUntil);
      const message = requested
        ? notice(
            rfq.buyerId,
            'BUYER',
            'NT-UC19-04',
            'Xưởng đã cập nhật giá',
            `${prefix} đã cập nhật giá cho yêu cầu ${rfq.code}, hiệu lực đến ${validUntil}.`,
          )
        : latest
          ? notice(
              rfq.buyerId,
              'BUYER',
              'NT-UC19-02',
              'Báo giá đã được cập nhật',
              `${prefix} vừa cập nhật báo giá cho yêu cầu ${rfq.code} (phiên bản ${quote.revision}). Vui lòng xem lại trước khi chấp nhận.`,
            )
          : notice(
              rfq.buyerId,
              'BUYER',
              'NT-UC19-01',
              'Có báo giá mới',
              `${prefix} đã báo giá cho yêu cầu ${rfq.code}: ${amount.toLocaleString('vi-VN')} đồng, hiệu lực đến ${validUntil}.`,
            );
      await this.events.emit(
        tx,
        current,
        user.id,
        latest ? 'QUOTE_UPDATED' : 'QUOTE_SUBMITTED',
        [message],
        quote.id,
        rfq.status,
      );
      return this.reads.sellerDetailIn(tx, user, row.id);
    });
  }

  decline(user: AuthenticatedUser, id: string, dto: DeclineDto) {
    return this.prisma.$transaction(async (tx) => {
      const row = await this.locked(tx, user, id);
      const { rfq, shop } = row;
      if (row.status !== 'PENDING') fail('19-04');
      if (!receiving(rfq, new Date())) fail('19-02');
      // Even a paused workshop may decline. A broadcast closes only after the last refusal.
      const values = declineValues(dto);
      await tx.invitation.update({
        where: { id: row.id },
        data: { status: 'DECLINED', ...values },
      });
      const broadcast = rfq.source === 'BROADCAST_CATEGORY';
      if (
        !broadcast ||
        !(await tx.invitation.count({ where: { rfqId: rfq.id, status: { not: 'DECLINED' } } }))
      ) {
        const expiredReason = broadcast ? 'ALL_SHOPS_DECLINED' : 'SHOP_DECLINED';
        const closed = await tx.rfq.update({
          where: { id: rfq.id },
          data: { status: 'EXPIRED', expiredReason },
        });
        await this.events.record(tx, closed, user.id, 'DECLINED', rfq.status, expiredReason);
        const reason =
          values.declineReason === 'OTHER' ? values.declineNote : reasons[values.declineReason];
        const body = broadcast
          ? `Tất cả xưởng đã từ chối yêu cầu ${rfq.code}.`
          : `Xưởng ${shop.name} không nhận yêu cầu ${rfq.code}: ${reason}.`;
        await this.events.emit(
          tx,
          closed,
          user.id,
          'RFQ_DECLINED',
          [notice(rfq.buyerId, 'BUYER', 'NT-UC19-03', 'Yêu cầu không được xưởng nhận', body)],
          '',
          rfq.status,
        );
      }
      return this.reads.sellerDetailIn(tx, user, row.id);
    });
  }

  requestUpdate(user: AuthenticatedUser, id: string) {
    const buyerId = requireBuyer(user, '20-05');
    return this.prisma.$transaction(async (tx) => {
      const ref = await tx.quote.findFirst({
        where: { id, invitation: { rfq: { buyerId } } },
        select: { invitation: { select: { id: true, rfqId: true } } },
      });
      if (!ref) fail('20-05');
      await this.prisma.lockRowsByIds(tx, 'rfqs', [ref.invitation.rfqId]);
      const row = await tx.invitation.findUnique({
        where: { id: ref.invitation.id },
        include: {
          rfq: true,
          shop: { select: { ownerId: true } },
          quotes: { orderBy: { revision: 'desc' }, take: 1 },
        },
      });
      if (!row || row.rfq.buyerId !== buyerId) fail('20-05');
      const {
        rfq,
        quotes: [latest],
      } = row;
      const now = new Date();
      if (
        rfq.status === 'ACCEPTED' ||
        rfq.status === 'CANCELLED' ||
        row.status !== 'QUOTED' ||
        latest?.id !== id ||
        (latest.status !== 'EXPIRED' && (latest.status !== 'VALID' || latest.validUntil > now)) ||
        (row.updateRequestStatus !== null && row.updateRequestStatus !== 'FULFILLED')
      )
        fail('20-06');
      if (latest.status === 'VALID')
        await tx.quote.update({ where: { id }, data: { status: 'EXPIRED' } });
      const updateDeadline = new Date(now.getTime() + 3 * DAY);
      const updated = await tx.invitation.update({
        where: { id: row.id },
        data: { updateRequestStatus: 'PENDING', updateRequestedAt: now, updateDeadline },
        select: { id: true, updateRequestStatus: true, updateDeadline: true },
      });
      const timestamp = updateDeadline.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      await this.events.emit(
        tx,
        rfq,
        buyerId,
        'QUOTE_UPDATE_REQUESTED',
        [
          notice(
            row.shop.ownerId,
            'SELLER',
            'NT-UC20-04',
            'Buyer yêu cầu cập nhật giá',
            `Buyer muốn cập nhật giá cho yêu cầu ${rfq.code}. Vui lòng trả lời trước ${timestamp}.`,
          ),
        ],
        latest.id,
      );
      return updated;
    });
  }

  declineUpdate(user: AuthenticatedUser, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const row = await this.locked(tx, user, id);
      if (
        !updateOpen(row, new Date()) ||
        row.rfq.status === 'ACCEPTED' ||
        row.rfq.status === 'CANCELLED'
      )
        fail('19-06');
      await tx.invitation.update({
        where: { id: row.id },
        data: { updateRequestStatus: 'REJECTED' },
      });
      await this.events.noUpdate(tx, row.rfq, user.id, row.shop.name, row.id);
      return this.reads.sellerDetailIn(tx, user, row.id);
    });
  }
}
