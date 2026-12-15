import { Injectable } from '@nestjs/common';
import { NotificationArea, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type OutboxSubjectType =
  'APPLICATION' | 'SHOP' | 'RFQ' | 'READY_ORDER' | 'CUSTOM_ORDER' | 'ARTICLE';

export type OutboxTemplate = `NT-UC${number}-${number}`;

/** One notification to create when the event is dispatched (snapshotted at emit time). */
export interface OutboxRecipient {
  userId: string;
  area: NotificationArea;
  /** Notification template code, e.g. `NT-UC01-01`. */
  template: OutboxTemplate;
  title: string;
  body: string;
}

export interface EmitEventInput {
  /** Event kind, e.g. `APPLICATION_SUBMITTED`. */
  kind: string;
  /** Notification target type: APPLICATION | SHOP | RFQ | READY_ORDER | CUSTOM_ORDER | ARTICLE. */
  subjectType: OutboxSubjectType;
  subjectId: string;
  /**
   * Unique per business operation (e.g. `application:<id>:submit:<revision>`), so retrying the same
   * operation never emits twice: a second emit with the same key is ignored.
   */
  operationKey: string;
  actorId?: string | null;
  beforeState?: string | null;
  afterState?: string | null;
  recipients: OutboxRecipient[];
}

/**
 * Transactional outbox (docs/design/architecture.md, pattern 4).
 * Call `emit(tx, …)` with the SAME transaction client that changes the business row, so the event
 * exists if and only if the change committed. The `outbox.dispatch` job turns events into notifications.
 *
 * @example
 *   await this.prisma.$transaction(async (tx) => {
 *     await tx.application.update({ ... });
 *     await this.outbox.emit(tx, { kind: 'APPLICATION_SUBMITTED', ... });
 *   });
 */
@Injectable()
export class OutboxService {
  constructor(private readonly prisma: PrismaService) {}

  async emit(tx: Prisma.TransactionClient, input: EmitEventInput): Promise<void> {
    const recipients = input.recipients.filter((recipient) => recipient.userId !== input.actorId);

    await tx.event.upsert({
      where: { operationKey: input.operationKey },
      update: {},
      create: {
        kind: input.kind,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        operationKey: input.operationKey,
        actorId: input.actorId ?? null,
        beforeState: input.beforeState ?? null,
        afterState: input.afterState ?? null,
        recipientsSnapshot: recipients as unknown as Prisma.InputJsonValue,
      },
    });
  }

  /** Convenience for code that is not already inside a transaction. */
  emitNow(input: EmitEventInput): Promise<void> {
    return this.prisma.$transaction((tx) => this.emit(tx, input));
  }
}
