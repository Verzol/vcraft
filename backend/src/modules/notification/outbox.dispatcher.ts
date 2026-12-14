import { Injectable, Logger } from '@nestjs/common';
import { Event, EventDispatchStatus } from '@prisma/client';
import { OutboxRecipient } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ScheduledJob } from '../jobs/scheduled-job.decorator';

export const OUTBOX_BATCH_SIZE = 50;
export const OUTBOX_MAX_BATCHES = 10;
const RETRY_DELAYS_MS = [10_000, 60_000, 300_000, 900_000, 3_600_000];
export const OUTBOX_MAX_RETRIES = RETRY_DELAYS_MS.length;

/**
 * Turns pending `events` into `notifications` (UC-29). Idempotent: the unique (event_id, user_id)
 * pair means a re-run after a crash never duplicates a notification.
 */
@Injectable()
export class OutboxDispatcher {
  private readonly logger = new Logger(OutboxDispatcher.name);

  constructor(private readonly prisma: PrismaService) {}

  @ScheduledJob({ name: 'outbox.dispatch', schedule: 'outbox' })
  async dispatchPendingEvents(): Promise<number> {
    // Keep retry eligibility fixed so backoff cannot expire during the same run.
    const dueAt = new Date();
    let dispatched = 0;
    for (let batch = 0; batch < OUTBOX_MAX_BATCHES; batch += 1) {
      const pending = await this.prisma.event.findMany({
        where: {
          dispatchStatus: EventDispatchStatus.PENDING,
          OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: dueAt } }],
        },
        orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
        take: OUTBOX_BATCH_SIZE,
      });
      for (const evt of pending) {
        if (await this.dispatchEvent(evt)) dispatched += 1;
      }
      if (pending.length < OUTBOX_BATCH_SIZE) break;
    }
    if (dispatched > 0) {
      this.logger.debug(`Dispatched ${dispatched} outbox event(s)`);
    }
    return dispatched;
  }

  private async dispatchEvent(evt: Event): Promise<boolean> {
    const recipients = evt.recipientsSnapshot as unknown as OutboxRecipient[];
    if (
      !Array.isArray(recipients) ||
      recipients.some((recipient) =>
        [recipient?.template, recipient?.title, recipient?.body].some(
          (value) => typeof value !== 'string' || value.trim() === '',
        ),
      )
    ) {
      const message = 'Invalid recipients snapshot: expected template, title, and body';
      this.logger.error(
        `Failed to dispatch event ${evt.id} (${evt.kind}, marking FAILED): ${message}`,
      );
      await this.prisma.event.update({
        where: { id: evt.id },
        data: {
          dispatchStatus: EventDispatchStatus.FAILED,
          nextRetryAt: null,
          lastError: message,
        },
      });
      return false;
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        if (recipients.length) {
          await tx.notification.createMany({
            data: recipients.map((r) => ({
              eventId: evt.id,
              userId: r.userId,
              template: r.template.slice(0, 30),
              area: r.area,
              targetType: evt.subjectType.slice(0, 40),
              targetId: evt.subjectId,
              title: r.title.slice(0, 150),
              body: r.body.slice(0, 500),
            })),
            skipDuplicates: true,
          });
        }
        await tx.event.update({
          where: { id: evt.id },
          data: {
            dispatchStatus: EventDispatchStatus.DISPATCHED,
            dispatchedAt: new Date(),
            nextRetryAt: null,
            lastError: null,
          },
        });
      });
      return true;
    } catch (err) {
      const retryDelay = RETRY_DELAYS_MS[evt.retryCount];
      const exhausted = retryDelay === undefined;
      const attempt = evt.retryCount + 1;
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Failed to dispatch event ${evt.id} (${evt.kind}, attempt ${attempt}/${OUTBOX_MAX_RETRIES + 1}${exhausted ? ', marking FAILED' : ''}): ${message}`,
        err instanceof Error ? err.stack : undefined,
      );
      await this.prisma.event.update({
        where: { id: evt.id },
        data: {
          lastError: message.slice(0, 500),
          ...(exhausted
            ? { dispatchStatus: EventDispatchStatus.FAILED, nextRetryAt: null }
            : {
                retryCount: { increment: 1 },
                nextRetryAt: new Date(Date.now() + retryDelay),
              }),
        },
      });
      return false;
    }
  }
}
