import { EventDispatchStatus, NotificationArea } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SCHEDULED_JOB_KEY, ScheduledJobOptions } from '../jobs/scheduled-job.decorator';
import {
  OUTBOX_BATCH_SIZE,
  OUTBOX_MAX_BATCHES,
  OUTBOX_MAX_RETRIES,
  OutboxDispatcher,
} from './outbox.dispatcher';

interface FakeEvent {
  id: string;
  kind: string;
  subjectType: string;
  subjectId: string;
  operationKey: string;
  actorId: string | null;
  beforeState: string | null;
  afterState: string | null;
  occurredAt: Date;
  recipientsSnapshot: unknown;
  dispatchStatus: EventDispatchStatus;
  dispatchedAt: Date | null;
  retryCount: number;
  nextRetryAt: Date | null;
  lastError: string | null;
}

interface FakeNotification {
  eventId: string;
  userId: string;
  template: string;
  area: NotificationArea;
  targetType: string;
  targetId: string;
  title: string;
  body: string;
}

function makeEvent(overrides: Partial<FakeEvent> = {}): FakeEvent {
  return {
    id: 'evt-1',
    kind: 'QUOTE_SUBMITTED',
    subjectType: 'RFQ',
    subjectId: 'rfq-1',
    operationKey: 'quote:q-1:submit',
    actorId: 'seller-1',
    beforeState: null,
    afterState: null,
    occurredAt: new Date('2026-12-01T10:00:00.000Z'),
    recipientsSnapshot: [
      {
        userId: 'buyer-1',
        area: NotificationArea.BUYER,
        template: 'NT-UC19-01',
        title: 'Có báo giá mới',
        body: 'Xưởng Bình An đã gửi báo giá cho yêu cầu YC-2026-0001.',
      },
    ],
    dispatchStatus: EventDispatchStatus.PENDING,
    dispatchedAt: null,
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
    ...overrides,
  };
}

function createPrismaHarness(
  initialEvents: FakeEvent[],
  initialNotifications: FakeNotification[] = [],
) {
  const events = initialEvents.map((e) => ({ ...e }));
  const notifications = initialNotifications.map((n) => ({ ...n }));
  const findManyCalls: unknown[] = [];
  const createManyCalls: unknown[] = [];

  const txNotificationCreateMany = jest.fn(
    ({ data, skipDuplicates }: { data: FakeNotification[]; skipDuplicates?: boolean }) => {
      createManyCalls.push({ data, skipDuplicates });
      let count = 0;
      for (const row of data) {
        const exists = notifications.some(
          (n) => n.eventId === row.eventId && n.userId === row.userId,
        );
        if (exists) {
          if (skipDuplicates) continue;
          throw new Error(`Unique constraint failed on (event_id, user_id)`);
        }
        notifications.push({ ...row });
        count += 1;
      }
      return Promise.resolve({ count });
    },
  );

  const eventUpdate = jest.fn(
    ({
      where,
      data,
    }: {
      where: { id: string };
      data: {
        dispatchStatus?: EventDispatchStatus;
        dispatchedAt?: Date;
        retryCount?: { increment: number } | number;
        nextRetryAt?: Date | null;
        lastError?: string | null;
      };
    }) => {
      const target = events.find((e) => e.id === where.id);
      if (!target) throw new Error(`Event ${where.id} not found`);
      if (data.dispatchStatus !== undefined) target.dispatchStatus = data.dispatchStatus;
      if (data.dispatchedAt !== undefined) target.dispatchedAt = data.dispatchedAt;
      if (data.nextRetryAt !== undefined) target.nextRetryAt = data.nextRetryAt;
      if (data.lastError !== undefined) target.lastError = data.lastError;
      if (typeof data.retryCount === 'number') {
        target.retryCount = data.retryCount;
      } else if (data.retryCount?.increment) {
        target.retryCount += data.retryCount.increment;
      }
      return Promise.resolve({ ...target });
    },
  );

  const tx = {
    notification: { createMany: txNotificationCreateMany },
    event: { update: eventUpdate },
  };

  const prisma = {
    event: {
      findMany: jest.fn(
        (args: {
          where: {
            dispatchStatus: EventDispatchStatus;
            OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: Date } }];
          };
          orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }];
          take: number;
        }) => {
          findManyCalls.push(args);
          const dueAt = args.where.OR[1].nextRetryAt.lte;
          const rows = events
            .filter((e) => e.dispatchStatus === args.where.dispatchStatus)
            .filter((e) => e.nextRetryAt === null || e.nextRetryAt <= dueAt)
            .sort(
              (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime() || a.id.localeCompare(b.id),
            );
          return Promise.resolve(rows.slice(0, args.take).map((e) => ({ ...e })));
        },
      ),
      update: eventUpdate,
    },
    $transaction: jest.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  return {
    prisma,
    events,
    notifications,
    findManyCalls,
    createManyCalls,
    txNotificationCreateMany,
    eventUpdate,
  };
}

describe('OutboxDispatcher (UC-29)', () => {
  it('registers the outbox.dispatch scheduled job metadata', () => {
    const metadata = Reflect.getMetadata(
      SCHEDULED_JOB_KEY,
      OutboxDispatcher.prototype.dispatchPendingEvents,
    ) as ScheduledJobOptions | undefined;

    expect(metadata).toEqual({ name: 'outbox.dispatch', schedule: 'outbox' });
  });

  it('fans out pending events into notifications and marks them DISPATCHED', async () => {
    const evt = makeEvent({
      recipientsSnapshot: [
        {
          userId: 'admin-1',
          area: NotificationArea.ADMIN,
          template: 'NT-UC01-01',
          title: 'Hồ sơ mới',
          body: 'Xưởng Tre Phú Vinh vừa gửi hồ sơ bán hàng.',
        },
        {
          userId: 'admin-2',
          area: NotificationArea.ADMIN,
          template: 'NT-UC01-01',
          title: 'Hồ sơ mới',
          body: 'Xưởng Tre Phú Vinh vừa gửi hồ sơ bán hàng.',
        },
      ],
      subjectType: 'APPLICATION',
      subjectId: 'app-1',
    });
    const harness = createPrismaHarness([evt]);
    const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);

    const dispatched = await dispatcher.dispatchPendingEvents();

    expect(dispatched).toBe(1);
    expect(harness.notifications).toEqual([
      {
        eventId: 'evt-1',
        userId: 'admin-1',
        template: 'NT-UC01-01',
        area: NotificationArea.ADMIN,
        targetType: 'APPLICATION',
        targetId: 'app-1',
        title: 'Hồ sơ mới',
        body: 'Xưởng Tre Phú Vinh vừa gửi hồ sơ bán hàng.',
      },
      {
        eventId: 'evt-1',
        userId: 'admin-2',
        template: 'NT-UC01-01',
        area: NotificationArea.ADMIN,
        targetType: 'APPLICATION',
        targetId: 'app-1',
        title: 'Hồ sơ mới',
        body: 'Xưởng Tre Phú Vinh vừa gửi hồ sơ bán hàng.',
      },
    ]);
    expect(harness.events[0].dispatchStatus).toBe(EventDispatchStatus.DISPATCHED);
    expect(harness.events[0].dispatchedAt).toBeInstanceOf(Date);
  });

  it('marks an empty recipient snapshot as DISPATCHED without creating notifications', async () => {
    const harness = createPrismaHarness([makeEvent({ recipientsSnapshot: [] })]);
    const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);

    const dispatched = await dispatcher.dispatchPendingEvents();

    expect(dispatched).toBe(1);
    expect(harness.txNotificationCreateMany).not.toHaveBeenCalled();
    expect(harness.events[0].dispatchStatus).toBe(EventDispatchStatus.DISPATCHED);
  });

  it.each([
    ['non-array snapshot', null],
    ['missing template', [{ title: 'Title', body: 'Body' }]],
    ['missing title', [{ template: 'NT-UC19-01', body: 'Body' }]],
    ['missing body', [{ template: 'NT-UC19-01', title: 'Title' }]],
    ['blank body', [{ template: 'NT-UC19-01', title: 'Title', body: ' ' }]],
  ])('marks %s as FAILED without retrying', async (_label, recipientsSnapshot) => {
    const event = makeEvent({ recipientsSnapshot, retryCount: 1, nextRetryAt: new Date(0) });
    const validEvent = makeEvent({ id: 'evt-ok' });
    const harness = createPrismaHarness([event, validEvent]);
    const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);
    const errorSpy = jest.spyOn(dispatcher['logger'], 'error').mockImplementation(() => undefined);

    expect(await dispatcher.dispatchPendingEvents()).toBe(1);

    expect(harness.notifications.map((notification) => notification.eventId)).toEqual(['evt-ok']);
    expect(harness.events[0]).toMatchObject({
      dispatchStatus: EventDispatchStatus.FAILED,
      retryCount: 1,
      nextRetryAt: null,
      lastError: expect.stringContaining('Invalid recipients snapshot'),
    });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('marking FAILED'));
  });

  it('returns 0 and opens no transaction when there are no pending events', async () => {
    const harness = createPrismaHarness([
      makeEvent({ id: 'evt-done', dispatchStatus: EventDispatchStatus.DISPATCHED }),
    ]);
    const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);

    const dispatched = await dispatcher.dispatchPendingEvents();

    expect(dispatched).toBe(0);
    expect(harness.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('truncates template, targetType, title, and body to data-dictionary lengths', async () => {
    const template = 'NT-UC99-01-' + 'Z'.repeat(30);
    const evt = makeEvent({
      subjectType: 'X'.repeat(60),
      recipientsSnapshot: [
        {
          userId: 'buyer-1',
          area: NotificationArea.BUYER,
          template,
          title: 'T'.repeat(200),
          body: 'B'.repeat(600),
        },
      ],
    });
    const harness = createPrismaHarness([evt]);
    const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);

    await dispatcher.dispatchPendingEvents();

    expect(harness.notifications[0]).toMatchObject({
      template: template.slice(0, 30),
      targetType: 'X'.repeat(40),
      title: 'T'.repeat(150),
      body: 'B'.repeat(500),
    });
  });

  it('increments retryCount and keeps event PENDING on transient failure', async () => {
    const evt = makeEvent({ id: 'evt-retry', retryCount: 0 });
    const okEvt = makeEvent({
      id: 'evt-ok',
      occurredAt: new Date('2026-12-01T10:01:00.000Z'),
    });
    const harness = createPrismaHarness([evt, okEvt]);
    harness.txNotificationCreateMany
      .mockRejectedValueOnce(new Error('DB transient error'))
      .mockResolvedValueOnce({ count: 1 });
    const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);
    const errorSpy = jest.spyOn(dispatcher['logger'], 'error').mockImplementation(() => undefined);

    const dispatched = await dispatcher.dispatchPendingEvents();

    expect(dispatched).toBe(1);
    expect(harness.events[0].retryCount).toBe(1);
    expect(harness.events[0].dispatchStatus).toBe(EventDispatchStatus.PENDING);
    expect(harness.events[0].dispatchedAt).toBeNull();
    expect(harness.events[1].dispatchStatus).toBe(EventDispatchStatus.DISPATCHED);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it('schedules all five backoff delays and marks FAILED when the last retry fails', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-01T11:00:00.000Z') });
    try {
      const harness = createPrismaHarness([makeEvent()]);
      harness.txNotificationCreateMany.mockRejectedValue(new Error('X'.repeat(600)));
      const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);
      const errorSpy = jest
        .spyOn(dispatcher['logger'], 'error')
        .mockImplementation(() => undefined);

      for (const [retryIndex, delay] of [10_000, 60_000, 300_000, 900_000, 3_600_000].entries()) {
        expect(await dispatcher.dispatchPendingEvents()).toBe(0);
        expect(harness.events[0]).toMatchObject({
          retryCount: retryIndex + 1,
          dispatchStatus: EventDispatchStatus.PENDING,
          nextRetryAt: new Date(Date.now() + delay),
          lastError: 'X'.repeat(500),
        });
        jest.advanceTimersByTime(delay - 1);
        expect(await dispatcher.dispatchPendingEvents()).toBe(0);
        expect(harness.txNotificationCreateMany).toHaveBeenCalledTimes(retryIndex + 1);
        jest.advanceTimersByTime(1);
      }

      expect(await dispatcher.dispatchPendingEvents()).toBe(0);
      expect(harness.events[0]).toMatchObject({
        retryCount: OUTBOX_MAX_RETRIES,
        dispatchStatus: EventDispatchStatus.FAILED,
        nextRetryAt: null,
        lastError: 'X'.repeat(500),
        dispatchedAt: null,
      });
      expect(errorSpy).toHaveBeenLastCalledWith(
        expect.stringContaining('marking FAILED'),
        expect.any(String),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not duplicate notifications when re-run or when recipientsSnapshot has duplicate userId (uses skipDuplicates)', async () => {
    const evt = makeEvent({
      id: 'evt-dup',
      recipientsSnapshot: [
        {
          userId: 'buyer-1',
          area: NotificationArea.BUYER,
          template: 'NT-UC19-01',
          title: 'Có báo giá mới',
          body: 'Nội dung 1',
        },
        {
          userId: 'buyer-1',
          area: NotificationArea.BUYER,
          template: 'NT-UC19-01',
          title: 'Có báo giá mới',
          body: 'Nội dung 1',
        },
      ],
    });
    const preExisting: FakeNotification[] = [
      {
        eventId: 'evt-dup',
        userId: 'buyer-1',
        template: 'NT-UC19-01',
        area: NotificationArea.BUYER,
        targetType: 'RFQ',
        targetId: 'rfq-1',
        title: 'Có báo giá mới',
        body: 'Nội dung 1',
      },
    ];
    const harness = createPrismaHarness([evt], preExisting);
    const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);

    await dispatcher.dispatchPendingEvents();

    // Simulate a second run against the same PENDING event (e.g. crash before status commit or manual re-run)
    harness.events[0].dispatchStatus = EventDispatchStatus.PENDING;
    await dispatcher.dispatchPendingEvents();

    expect(harness.notifications).toHaveLength(1);
    expect(harness.createManyCalls).toHaveLength(2);
    expect(harness.createManyCalls[0]).toMatchObject({ skipDuplicates: true });
    expect(harness.createManyCalls[1]).toMatchObject({ skipDuplicates: true });
  });

  it('drains due events in order by timestamp and ID, up to ten batches', async () => {
    const occurredAt = new Date('2026-12-01T00:00:00.000Z');
    const oldest = makeEvent({ id: 'oldest', occurredAt: new Date(0), recipientsSnapshot: [] });
    const batchLimit = OUTBOX_BATCH_SIZE * OUTBOX_MAX_BATCHES;
    const pendingEvents = Array.from({ length: batchLimit }, (_, idx) =>
      makeEvent({
        id: `evt-${String(batchLimit - idx).padStart(3, '0')}`,
        occurredAt,
        recipientsSnapshot: [],
      }),
    );
    const deferredEvents = [
      makeEvent({ id: 'evt-dispatched', dispatchStatus: EventDispatchStatus.DISPATCHED }),
      makeEvent({ id: 'evt-failed', dispatchStatus: EventDispatchStatus.FAILED }),
      makeEvent({ id: 'evt-future', occurredAt: new Date(0), nextRetryAt: new Date('2099-01-01') }),
    ];
    const harness = createPrismaHarness([...deferredEvents, ...pendingEvents, oldest]);
    const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);

    expect(await dispatcher.dispatchPendingEvents()).toBe(batchLimit);

    expect(harness.findManyCalls).toHaveLength(OUTBOX_MAX_BATCHES);
    expect(harness.findManyCalls[0]).toEqual({
      where: {
        dispatchStatus: EventDispatchStatus.PENDING,
        OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: expect.any(Date) } }],
      },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      take: OUTBOX_BATCH_SIZE,
    });
    const dispatchedIds = harness.eventUpdate.mock.calls.map(([{ where }]) => where.id);
    expect(dispatchedIds).toEqual([
      oldest.id,
      ...pendingEvents
        .slice(1)
        .reverse()
        .map((evt) => evt.id),
    ]);
    expect(await dispatcher.dispatchPendingEvents()).toBe(1);
    expect(harness.eventUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { id: pendingEvents[0].id } }),
    );
  });

  it('does not retry an event if its backoff expires while the same run is processing', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-01T11:00:00.000Z') });
    try {
      const failed = makeEvent({ id: 'evt-failed-in-run' });
      const slow = makeEvent({ id: 'evt-slow' });
      const others = Array.from({ length: OUTBOX_BATCH_SIZE - 2 }, (_, idx) =>
        makeEvent({ id: `evt-z-${idx}`, recipientsSnapshot: [] }),
      );
      const harness = createPrismaHarness([failed, slow, ...others]);
      harness.txNotificationCreateMany
        .mockRejectedValueOnce(new Error('Transient failure'))
        .mockImplementationOnce(async () => {
          jest.advanceTimersByTime(10_001);
          return { count: 1 };
        });
      const dispatcher = new OutboxDispatcher(harness.prisma as unknown as PrismaService);
      jest.spyOn(dispatcher['logger'], 'error').mockImplementation(() => undefined);

      expect(await dispatcher.dispatchPendingEvents()).toBe(OUTBOX_BATCH_SIZE - 1);
      expect(harness.txNotificationCreateMany).toHaveBeenCalledTimes(2);

      expect(await dispatcher.dispatchPendingEvents()).toBe(1);
      expect(harness.events[0]).toMatchObject({
        dispatchStatus: EventDispatchStatus.DISPATCHED,
        retryCount: 1,
        nextRetryAt: null,
        lastError: null,
      });
    } finally {
      jest.useRealTimers();
    }
  });
});
