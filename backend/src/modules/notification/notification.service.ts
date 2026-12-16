import { HttpStatus, Injectable } from '@nestjs/common';
import { NotificationArea, Prisma } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ListNotificationsQueryDto } from './dto/list-notifications.dto';

const DEFAULT_LIMIT = 20;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** UC-29 Error Messages; texts match docs/design/error-codes.md §3.7. */
export const NotificationError = {
  LOAD_FAILED: 'ERR-UC29-01',
  READ_ALL_FAILED: 'ERR-UC29-02',
  NOT_FOUND: 'ERR-UC29-03',
} as const;

export interface NotificationItemView {
  id: string;
  template: string;
  area: NotificationArea;
  targetType: string;
  targetId: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListView {
  items: NotificationItemView[];
  nextCursor: string | null;
  hasMore: boolean;
}

export const NOTIFICATION_SELECT = {
  id: true,
  template: true,
  area: true,
  targetType: true,
  targetId: true,
  title: true,
  body: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

type RawNotification = Prisma.NotificationGetPayload<{ select: typeof NOTIFICATION_SELECT }>;

function toNotificationItem(row: RawNotification): NotificationItemView {
  return {
    id: row.id,
    template: row.template,
    area: row.area,
    targetType: row.targetType,
    targetId: row.targetId,
    title: row.title,
    body: row.body,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function invalidCursor() {
  return new BusinessException(
    SysError.VALIDATION,
    'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.',
    HttpStatus.UNPROCESSABLE_ENTITY,
    { errors: ['cursor không hợp lệ'] },
  );
}

function loadFailed() {
  return new BusinessException(
    NotificationError.LOAD_FAILED,
    'Không tải được thông báo. Vui lòng thử lại.',
    HttpStatus.INTERNAL_SERVER_ERROR,
  );
}

function readAllFailed() {
  return new BusinessException(
    NotificationError.READ_ALL_FAILED,
    'Chưa đánh dấu đã đọc được. Vui lòng thử lại.',
    HttpStatus.INTERNAL_SERVER_ERROR,
  );
}

function notFound() {
  return new BusinessException(
    NotificationError.NOT_FOUND,
    'Không tìm thấy thông báo này hoặc bạn không có quyền xem.',
    HttpStatus.NOT_FOUND,
  );
}

/**
 * UC-29 notification centre. Every query is scoped to the signed-in account (`userId = user.id`,
 * BR-2, BR-14) and returns explicitly mapped DTOs without leaking foreign or missing ids (Alt-09).
 */
@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  async unreadCount(userId: string): Promise<{ count: number }> {
    try {
      const count = await this.prisma.notification.count({
        where: { userId, readAt: null },
      });
      return { count };
    } catch (err) {
      if (err instanceof BusinessException) throw err;
      throw loadFailed();
    }
  }

  async list(userId: string, query: ListNotificationsQueryDto): Promise<NotificationListView> {
    const limit = query.limit ?? DEFAULT_LIMIT;
    const filter = query.filter ?? 'all';
    const cursorId = query.cursor ?? null;

    if (cursorId !== null && !isUuid(cursorId)) {
      throw invalidCursor();
    }

    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(filter === 'unread' ? { readAt: null } : {}),
    };

    try {
      // Verify cursor ownership before passing it to Prisma's native cursor so a foreign or unknown
      // id never reveals ordering or timestamps of another account's rows (BR-2, BR-14).
      let anchor: { id: string } | null = null;
      if (cursorId !== null) {
        anchor = await this.prisma.notification.findFirst({
          where: { id: cursorId, userId },
          select: { id: true },
        });
        if (!anchor) {
          return { items: [], nextCursor: null, hasMore: false };
        }
      }

      const batch = await this.prisma.notification.findMany({
        where,
        select: NOTIFICATION_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(anchor ? { cursor: anchor } : {}),
        take: limit + (anchor ? 2 : 1),
      });

      // Native cursors are inclusive. A newly read anchor may already have been filtered out,
      // so discard only an actual match and keep one extra row to determine hasMore.
      const rows = anchor && batch[0]?.id === anchor.id ? batch.slice(1) : batch;
      const hasMore = rows.length > limit;
      const pageRows = hasMore ? rows.slice(0, limit) : rows;
      const last = pageRows[pageRows.length - 1];
      const nextCursor = hasMore && last ? last.id : null;

      return {
        items: pageRows.map(toNotificationItem),
        nextCursor,
        hasMore,
      };
    } catch (err) {
      if (err instanceof BusinessException) throw err;
      throw loadFailed();
    }
  }

  async getById(userId: string, id: string): Promise<NotificationItemView> {
    if (!isUuid(id)) throw notFound();
    try {
      const row = await this.prisma.notification.findFirst({
        where: { id, userId },
        select: NOTIFICATION_SELECT,
      });
      if (!row) throw notFound();
      return toNotificationItem(row);
    } catch (err) {
      if (err instanceof BusinessException) throw err;
      throw loadFailed();
    }
  }

  async markRead(userId: string, id: string): Promise<NotificationItemView> {
    if (!isUuid(id)) throw notFound();

    const row = await this.prisma.$transaction(async (tx) => {
      await tx.notification.updateMany({
        where: { id, userId, readAt: null },
        data: { readAt: new Date() },
      });
      return tx.notification.findFirst({
        where: { id, userId },
        select: NOTIFICATION_SELECT,
      });
    });

    if (!row) throw notFound();
    return toNotificationItem(row);
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    try {
      const result = await this.prisma.notification.updateMany({
        where: { userId, readAt: null },
        data: { readAt: new Date() },
      });
      return { updated: result.count };
    } catch (err) {
      if (err instanceof BusinessException) throw err;
      throw readAllFailed();
    }
  }
}
