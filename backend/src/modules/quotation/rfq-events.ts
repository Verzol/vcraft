import { Injectable } from '@nestjs/common';
import type { Prisma, Rfq, RfqStatus } from '@prisma/client';
import {
  OutboxRecipient,
  OutboxService,
  OutboxTemplate,
} from '../../infrastructure/outbox/outbox.service';

export function notice(
  userId: string,
  area: 'BUYER' | 'SELLER',
  template: OutboxTemplate,
  title: string,
  body: string,
): OutboxRecipient {
  return { userId, area, template, title, body };
}

// Every state transition and its notifications are part of the same transaction.
@Injectable()
export class RfqEvents {
  constructor(private readonly outbox: OutboxService) {}

  async record(
    tx: Prisma.TransactionClient,
    rfq: Rfq,
    actorId: string | null,
    action: string,
    fromState: RfqStatus | null,
    reason?: string | null,
  ) {
    await tx.rfqEvent.create({
      data: { rfqId: rfq.id, actorId, action, fromState, toState: rfq.status, reason },
    });
  }

  async emit(
    tx: Prisma.TransactionClient,
    rfq: Rfq,
    actorId: string | null,
    kind: string,
    recipients: OutboxRecipient[],
    discriminator = '',
    beforeState?: RfqStatus,
  ) {
    if (!recipients.length) return;
    await this.outbox.emit(tx, {
      subjectType: 'RFQ',
      subjectId: rfq.id,
      kind,
      actorId,
      recipients,
      beforeState: beforeState ?? rfq.status,
      afterState: rfq.status,
      operationKey: `rfq:${rfq.id}:${kind}:${discriminator}`,
    });
  }

  async noUpdate(
    tx: Prisma.TransactionClient,
    rfq: Rfq,
    actorId: string | null,
    shopName: string,
    invitationId: string,
  ) {
    const reason = actorId ? 'đã từ chối' : 'quá 3 ngày chưa trả lời';
    await this.emit(
      tx,
      rfq,
      actorId,
      'QUOTE_UPDATE_CLOSED',
      [
        notice(
          rfq.buyerId,
          'BUYER',
          'NT-UC19-05',
          'Xưởng không cập nhật giá',
          `Xưởng ${shopName} không cập nhật giá cho yêu cầu ${rfq.code} (${reason}). Bạn có thể tạo yêu cầu mới.`,
        ),
      ],
      invitationId,
    );
  }
}
