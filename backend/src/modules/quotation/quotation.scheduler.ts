import { Injectable } from '@nestjs/common';
import type { Prisma, RfqExpiredReason } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ScheduledJob } from '../jobs/scheduled-job.decorator';
import { notice, RfqEvents } from './rfq-events';
import { DAY, formatDate, vnDay } from './rfq-rules';

const expiryLabels: Record<RfqExpiredReason, string> = {
  RESPONSE_TIMEOUT: 'Quá hạn phản hồi',
  DEADLINE_PASSED: 'Hết hạn nhận báo giá',
  ALL_QUOTES_EXPIRED: 'Mọi báo giá đã hết hiệu lực',
  SHOP_DECLINED: 'Xưởng không nhận',
  ALL_SHOPS_DECLINED: 'Tất cả xưởng không nhận',
};

@Injectable()
export class QuotationScheduler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: RfqEvents,
  ) {}

  @ScheduledJob({ name: 'quotation.check-deadlines', schedule: 'every-15-minutes' })
  async checkDeadlines() {
    const now = new Date();
    const horizon = new Date(now.getTime() + DAY);
    // Scan only open RFQs with a near/overdue deadline or an outstanding update.
    const due: Prisma.RfqWhereInput = {
      status: { in: ['SENT', 'RECEIVING_QUOTES', 'EXPIRED'] },
      OR: [
        { status: { in: ['SENT', 'RECEIVING_QUOTES'] }, deadline: { lte: horizon } },
        { invitations: { some: { updateRequestStatus: 'PENDING', updateDeadline: { lte: now } } } },
        {
          invitations: {
            some: { quotes: { some: { status: 'VALID', validUntil: { lte: horizon } } } },
          },
        },
      ],
    };
    let cursor: string | undefined;
    for (;;) {
      const rows = await this.prisma.rfq.findMany({
        where: { ...due, ...(cursor ? { id: { gt: cursor } } : {}) },
        orderBy: { id: 'asc' },
        take: 100,
        select: { id: true },
      });
      for (const row of rows) await this.checkOne(row.id, now);
      if (rows.length < 100) return;
      cursor = rows[rows.length - 1].id;
    }
  }

  async checkOne(id: string, now: Date) {
    await this.prisma.$transaction(async (tx) => {
      // A concurrent acceptance/cancellation may have won since the scan.
      await this.prisma.lockRowsByIds(tx, 'rfqs', [id]);
      const rfq = await tx.rfq.findUnique({
        where: { id },
        include: {
          events: { where: { action: 'EXTENDED' }, select: { occurredAt: true }, take: 1 },
          invitations: {
            include: {
              shop: { select: { name: true, ownerId: true } },
              quotes: { orderBy: { revision: 'desc' }, take: 1 },
            },
          },
        },
      });
      if (
        !rfq ||
        rfq.status === 'ACCEPTED' ||
        rfq.status === 'CANCELLED' ||
        rfq.status === 'DRAFT' ||
        !rfq.deadline
      )
        return;
      const { deadline } = rfq;
      const start = rfq.events[0]?.occurredAt ?? rfq.firstSentAt;
      const remindShops =
        rfq.status !== 'EXPIRED' &&
        deadline > now &&
        deadline.getTime() - now.getTime() <= DAY &&
        start &&
        Date.parse(vnDay(deadline)) - Date.parse(vnDay(start)) >= 2 * DAY;
      let valid = 0;
      let lastQuote: { id: string; validUntil: Date } | null = null;
      for (const invitation of rfq.invitations) {
        const {
          shop,
          quotes: [quote],
        } = invitation;
        if (
          invitation.updateRequestStatus === 'PENDING' &&
          invitation.updateDeadline &&
          invitation.updateDeadline <= now
        ) {
          await tx.invitation.update({
            where: { id: invitation.id },
            data: { updateRequestStatus: 'EXPIRED' },
          });
          await this.events.noUpdate(tx, rfq, null, shop.name, invitation.id);
        }
        if (rfq.status === 'EXPIRED') continue;
        if (remindShops && invitation.status === 'PENDING' && !invitation.remindedAt) {
          await tx.invitation.update({ where: { id: invitation.id }, data: { remindedAt: now } });
          await this.events.emit(
            tx,
            rfq,
            null,
            'RFQ_REMINDER',
            [
              notice(
                shop.ownerId,
                'SELLER',
                'NT-UC18-02',
                'Yêu cầu báo giá sắp hết hạn',
                `Yêu cầu ${rfq.code} sẽ đóng nhận báo giá vào cuối ngày ${formatDate(deadline)}. Bạn chưa phản hồi.`,
              ),
            ],
            `${invitation.id}:${rfq.extensionCount}`,
          );
        }
        if (!quote) continue;
        if (!lastQuote || quote.validUntil > lastQuote.validUntil) lastQuote = quote;
        if (quote.status !== 'VALID') continue;
        if (quote.validUntil <= now) {
          await tx.quote.update({ where: { id: quote.id }, data: { status: 'EXPIRED' } });
          continue;
        }
        valid++;
        const reminderAt = quote.validUntil.getTime() - DAY;
        if (
          !quote.remindedAt &&
          now.getTime() >= reminderAt &&
          quote.createdAt.getTime() <= reminderAt
        ) {
          await tx.quote.update({ where: { id: quote.id }, data: { remindedAt: now } });
          await this.events.emit(
            tx,
            rfq,
            null,
            'QUOTE_REMINDER',
            [
              notice(
                rfq.buyerId,
                'BUYER',
                'NT-UC20-01',
                'Báo giá sắp hết hiệu lực',
                `Báo giá của xưởng ${shop.name} cho yêu cầu ${rfq.code} hết hiệu lực lúc 23:59 ${formatDate(quote.validUntil)}. Hãy chốt trước hạn để giữ mức giá đã chào.`,
              ),
            ],
            quote.id,
          );
        }
      }
      if (rfq.status === 'EXPIRED' || deadline > now) return;
      if (valid) {
        // The outbox's unique operation key is the durable "already notified" marker.
        await this.events.emit(
          tx,
          rfq,
          null,
          'RFQ_AWAITING_SELECTION',
          [
            notice(
              rfq.buyerId,
              'BUYER',
              'NT-UC18-03',
              'Yêu cầu chờ bạn lựa chọn',
              `Yêu cầu ${rfq.code} đã đóng nhận báo giá với ${valid} báo giá còn hiệu lực. Hãy so sánh và chọn một báo giá.`,
            ),
          ],
          String(rfq.extensionCount),
        );
        return;
      }
      const reason = lastQuote
        ? 'ALL_QUOTES_EXPIRED'
        : rfq.source === 'BROADCAST_CATEGORY'
          ? 'DEADLINE_PASSED'
          : 'RESPONSE_TIMEOUT';
      const expired = await tx.rfq.update({
        where: { id },
        data: { status: 'EXPIRED', expiredReason: reason },
      });
      await this.events.record(tx, expired, null, 'EXPIRED', rfq.status, reason);
      await this.events.emit(
        tx,
        expired,
        null,
        'RFQ_EXPIRED',
        [
          notice(
            rfq.buyerId,
            'BUYER',
            'NT-UC18-04',
            'Yêu cầu báo giá đã hết hạn',
            `Yêu cầu ${rfq.code} đã hết hạn: ${expiryLabels[reason]}.`,
          ),
        ],
        lastQuote?.id ?? String(rfq.extensionCount),
        rfq.status,
      );
    });
  }
}
