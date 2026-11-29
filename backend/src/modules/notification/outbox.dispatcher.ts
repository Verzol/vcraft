import { Injectable, Logger } from '@nestjs/common';
import { EventDispatchStatus } from '@prisma/client';
import { OutboxRecipient } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ScheduledJob } from '../jobs/scheduled-job.decorator';

const BATCH_SIZE = 50;
const MAX_RETRIES = 5;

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
    const pending = await this.prisma.event.findMany({
      where: { dispatchStatus: EventDispatchStatus.PENDING },
      orderBy: { occurredAt: 'asc' },
      take: BATCH_SIZE,
    });

    let dispatched = 0;
    for (const evt of pending) {
      const recipients = Array.isArray(evt.recipientsSnapshot)
        ? (evt.recipientsSnapshot as unknown as OutboxRecipient[])
        : [];
      try {
        await this.prisma.$transaction(async (tx) => {
          if (recipients.length) {
            await tx.notification.createMany({
              data: recipients.map((r) => ({
                eventId: evt.id,
                userId: r.userId,
                template: (r.template ?? evt.kind).slice(0, 30),
                area: r.area,
                targetType: evt.subjectType,
                targetId: evt.subjectId,
                title: (r.title ?? 'Thông báo mới từ vCraft').slice(0, 150),
                body: (r.body ?? '').slice(0, 500),
              })),
              skipDuplicates: true,
            });
          }
          await tx.event.update({
            where: { id: evt.id },
            data: {
              dispatchStatus: EventDispatchStatus.DISPATCHED,
              dispatchedAt: new Date(),
            },
          });
        });
        dispatched += 1;
      } catch (err) {
        this.logger.error(`Failed to dispatch event ${evt.id}: ${(err as Error).message}`);
        await this.prisma.event.update({
          where: { id: evt.id },
          data: {
            retryCount: { increment: 1 },
            ...(evt.retryCount + 1 >= MAX_RETRIES
              ? { dispatchStatus: EventDispatchStatus.FAILED }
              : {}),
          },
        });
      }
    }
    return dispatched;
  }
}
