import { HttpStatus } from '@nestjs/common';
import { NotificationArea } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  NOTIFICATION_SELECT,
  NotificationError,
  NotificationService,
} from './notification.service';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const NOTIF_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const NOTIF_2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const NOTIF_3 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
const TARGET_1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

function makeRow(
  overrides: Partial<{
    id: string;
    template: string;
    area: NotificationArea;
    targetType: string;
    targetId: string;
    title: string;
    body: string;
    readAt: Date | null;
    createdAt: Date;
    eventId: string;
    userId: string;
  }> = {},
) {
  return {
    id: overrides.id ?? NOTIF_1,
    template: overrides.template ?? 'NT-UC19-01',
    area: overrides.area ?? NotificationArea.BUYER,
    targetType: overrides.targetType ?? 'RFQ',
    targetId: overrides.targetId ?? TARGET_1,
    title: overrides.title ?? 'Có báo giá mới',
    body: overrides.body ?? 'Xưởng Bình An đã gửi báo giá cho yêu cầu YC-2026-0001.',
    readAt: overrides.readAt === undefined ? null : overrides.readAt,
    createdAt: overrides.createdAt ?? new Date('2026-12-10T08:00:00.000Z'),
    ...(overrides.eventId ? { eventId: overrides.eventId } : {}),
    ...(overrides.userId ? { userId: overrides.userId } : {}),
  };
}

describe('NotificationService (UC-29)', () => {
  let service: NotificationService;
  let prisma: {
    notification: {
      count: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      notification: {
        count: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    service = new NotificationService(prisma as unknown as PrismaService);
  });

  describe('unreadCount', () => {
    it('returns the unread row count scoped to the current user', async () => {
      prisma.notification.count.mockResolvedValue(7);

      const res = await service.unreadCount(USER_A);

      expect(res).toEqual({ count: 7 });
      expect(prisma.notification.count).toHaveBeenCalledWith({
        where: { userId: USER_A, readAt: null },
      });
    });

    it('maps unexpected DB failures to ERR-UC29-01 (500)', async () => {
      prisma.notification.count.mockRejectedValue(new Error('db down'));

      await expect(service.unreadCount(USER_A)).rejects.toMatchObject({
        code: NotificationError.LOAD_FAILED,
      });
      try {
        await service.unreadCount(USER_A);
      } catch (err) {
        expect(err).toBeInstanceOf(BusinessException);
        expect((err as BusinessException).getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      }
    });
  });

  describe('list', () => {
    it('returns paginated items ordered newest-first with UUID nextCursor and hasMore', async () => {
      const t3 = new Date('2026-12-10T10:00:00.000Z');
      const t2 = new Date('2026-12-10T09:00:00.000Z');
      const t1 = new Date('2026-12-10T08:00:00.000Z');
      prisma.notification.findMany.mockResolvedValue([
        makeRow({ id: NOTIF_3, createdAt: t3, eventId: 'evt-leak', userId: USER_A }),
        makeRow({ id: NOTIF_2, createdAt: t2 }),
        makeRow({ id: NOTIF_1, createdAt: t1 }),
      ]);

      const res = await service.list(USER_A, { limit: 2 });

      expect(prisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId: USER_A },
        select: NOTIFICATION_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 3,
      });
      expect(res.hasMore).toBe(true);
      expect(res.nextCursor).toBe(NOTIF_2);
      expect(res.items).toHaveLength(2);
      expect(Object.keys(res.items[0]!).sort()).toEqual([
        'area',
        'body',
        'createdAt',
        'id',
        'readAt',
        'targetId',
        'targetType',
        'template',
        'title',
      ]);
      expect(res.items[0]).toEqual({
        id: NOTIF_3,
        template: 'NT-UC19-01',
        area: NotificationArea.BUYER,
        targetType: 'RFQ',
        targetId: TARGET_1,
        title: 'Có báo giá mới',
        body: 'Xưởng Bình An đã gửi báo giá cho yêu cầu YC-2026-0001.',
        readAt: null,
        createdAt: t3.toISOString(),
      });
    });

    it('excludes the verified cursor when it still matches the unread filter', async () => {
      prisma.notification.findFirst.mockResolvedValue({ id: NOTIF_2 });
      prisma.notification.findMany.mockResolvedValue([
        makeRow({ id: NOTIF_2 }),
        makeRow({ id: NOTIF_1 }),
      ]);

      const res = await service.list(USER_A, { limit: 20, filter: 'unread', cursor: NOTIF_2 });

      expect(prisma.notification.findFirst).toHaveBeenCalledWith({
        where: { id: NOTIF_2, userId: USER_A },
        select: { id: true },
      });
      expect(prisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId: USER_A, readAt: null },
        select: NOTIFICATION_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        cursor: { id: NOTIF_2 },
        take: 22,
      });
      expect(res.hasMore).toBe(false);
      expect(res.nextCursor).toBeNull();
      expect(res.items.map((item) => item.id)).toEqual([NOTIF_1]);
    });

    it.each([true, false])(
      'keeps the first unread successor and lookahead when the anchor becomes read: %s',
      async (becameRead) => {
        // Same timestamp: the descending id is the tie-breaker. WHERE runs before OFFSET.
        const rows = [
          makeRow({ id: NOTIF_3, readAt: becameRead ? new Date() : null }),
          makeRow({ id: NOTIF_2 }),
          makeRow({ id: NOTIF_1 }),
        ];
        prisma.notification.findFirst.mockResolvedValue({ id: NOTIF_3 });
        prisma.notification.findMany.mockImplementation(
          async ({ skip = 0, take }: { skip?: number; take: number }) =>
            rows.filter((row) => row.readAt === null).slice(skip, skip + take),
        );

        const res = await service.list(USER_A, {
          cursor: NOTIF_3.toUpperCase(),
          filter: 'unread',
          limit: 1,
        });

        expect(res.items.map((item) => item.id)).toEqual([NOTIF_2]);
        expect(res.hasMore).toBe(true);
        expect(res.nextCursor).toBe(NOTIF_2);
      },
    );

    it('does not skip the only unread row left after the cursor was marked read', async () => {
      prisma.notification.findFirst.mockResolvedValue({ id: NOTIF_2 });
      prisma.notification.findMany.mockImplementation(
        async ({ skip = 0 }: { skip?: number }) => [makeRow({ id: NOTIF_1 })].slice(skip),
      );

      const res = await service.list(USER_A, { filter: 'unread', cursor: NOTIF_2 });

      expect(res.items.map((item) => item.id)).toEqual([NOTIF_1]);
      expect(res.hasMore).toBe(false);
      expect(res.nextCursor).toBeNull();
    });

    it('returns an empty page without querying findMany when cursor id belongs to another user or does not exist', async () => {
      prisma.notification.findFirst.mockResolvedValue(null);

      const res = await service.list(USER_B, { limit: 10, cursor: NOTIF_1 });

      expect(prisma.notification.findFirst).toHaveBeenCalledWith({
        where: { id: NOTIF_1, userId: USER_B },
        select: { id: true },
      });
      expect(prisma.notification.findMany).not.toHaveBeenCalled();
      expect(res).toEqual({ items: [], nextCursor: null, hasMore: false });
    });

    it('rejects a non-UUID cursor with ERR-SYS-07 (422)', async () => {
      await expect(service.list(USER_A, { cursor: 'not-a-valid-cursor' })).rejects.toMatchObject({
        code: SysError.VALIDATION,
      });
      expect(prisma.notification.findFirst).not.toHaveBeenCalled();
      expect(prisma.notification.findMany).not.toHaveBeenCalled();
    });

    it('maps unexpected DB failures to ERR-UC29-01 (500)', async () => {
      prisma.notification.findMany.mockRejectedValue(new Error('timeout'));

      await expect(service.list(USER_A, {})).rejects.toMatchObject({
        code: NotificationError.LOAD_FAILED,
      });
    });
  });

  describe('getById', () => {
    it('returns the mapped item when it belongs to the user', async () => {
      const readAt = new Date('2026-12-10T08:30:00.000Z');
      prisma.notification.findFirst.mockResolvedValue(makeRow({ id: NOTIF_1, readAt }));

      const res = await service.getById(USER_A, NOTIF_1);

      expect(prisma.notification.findFirst).toHaveBeenCalledWith({
        where: { id: NOTIF_1, userId: USER_A },
        select: NOTIFICATION_SELECT,
      });
      expect(res.id).toBe(NOTIF_1);
      expect(res.readAt).toBe(readAt.toISOString());
    });

    it('returns identical ERR-UC29-03 (404) for foreign/missing id and non-UUID id without touching state', async () => {
      prisma.notification.findFirst.mockResolvedValue(null);

      let foreignErr: BusinessException | undefined;
      try {
        await service.getById(USER_B, NOTIF_1);
      } catch (err) {
        foreignErr = err as BusinessException;
      }

      let badUuidErr: BusinessException | undefined;
      try {
        await service.getById(USER_B, 'not-a-uuid');
      } catch (err) {
        badUuidErr = err as BusinessException;
      }

      expect(foreignErr).toBeInstanceOf(BusinessException);
      expect(badUuidErr).toBeInstanceOf(BusinessException);
      expect(foreignErr!.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(badUuidErr!.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(foreignErr!.getResponse()).toEqual(badUuidErr!.getResponse());
      expect(foreignErr!.code).toBe(NotificationError.NOT_FOUND);
      expect(prisma.notification.findFirst).toHaveBeenCalledTimes(1);
      expect(prisma.notification.updateMany).not.toHaveBeenCalled();
    });

    it('maps unexpected DB failures to ERR-UC29-01 without swallowing ERR-UC29-03', async () => {
      prisma.notification.findFirst.mockRejectedValue(new Error('connection lost'));

      await expect(service.getById(USER_A, NOTIF_1)).rejects.toMatchObject({
        code: NotificationError.LOAD_FAILED,
      });
    });
  });

  describe('markRead', () => {
    it('sets readAt only when null inside one transaction (idempotent) and returns the mapped item', async () => {
      const readAt = new Date('2026-12-10T09:00:00.000Z');
      prisma.notification.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });
      prisma.notification.findFirst.mockResolvedValue(makeRow({ id: NOTIF_1, readAt }));

      const first = await service.markRead(USER_A, NOTIF_1);
      const second = await service.markRead(USER_A, NOTIF_1);

      expect(prisma.$transaction).toHaveBeenCalledTimes(2);
      expect(prisma.notification.updateMany).toHaveBeenNthCalledWith(1, {
        where: { id: NOTIF_1, userId: USER_A, readAt: null },
        data: { readAt: expect.any(Date) },
      });
      expect(prisma.notification.updateMany).toHaveBeenNthCalledWith(2, {
        where: { id: NOTIF_1, userId: USER_A, readAt: null },
        data: { readAt: expect.any(Date) },
      });
      expect(first.readAt).toBe(readAt.toISOString());
      expect(second.readAt).toBe(readAt.toISOString());
    });

    it('rejects another user id with ERR-UC29-03 and never updates foreign rows', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 0 });
      prisma.notification.findFirst.mockResolvedValue(null);

      await expect(service.markRead(USER_B, NOTIF_1)).rejects.toMatchObject({
        code: NotificationError.NOT_FOUND,
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { id: NOTIF_1, userId: USER_B, readAt: null },
        data: { readAt: expect.any(Date) },
      });
    });

    it('rejects non-UUID id with ERR-UC29-03 before touching Prisma', async () => {
      await expect(service.markRead(USER_A, 'bad-id')).rejects.toMatchObject({
        code: NotificationError.NOT_FOUND,
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.notification.updateMany).not.toHaveBeenCalled();
      expect(prisma.notification.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('markAllRead', () => {
    it('updates all unread rows scoped to the user in a single updateMany and returns count', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 40 });

      const res = await service.markAllRead(USER_A);

      expect(res).toEqual({ updated: 40 });
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { userId: USER_A, readAt: null },
        data: { readAt: expect.any(Date) },
      });
    });

    it('maps unexpected DB failure to ERR-UC29-02 (500)', async () => {
      prisma.notification.updateMany.mockRejectedValue(new Error('deadlock'));

      try {
        await service.markAllRead(USER_A);
        fail('Expected BusinessException');
      } catch (err) {
        expect(err).toBeInstanceOf(BusinessException);
        expect((err as BusinessException).code).toBe(NotificationError.READ_ALL_FAILED);
        expect((err as BusinessException).getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      }
    });
  });
});
