/**
 * Notification centre data (UC-29). Shapes follow docs/design/data-dictionary.md (`notifications`)
 * and the endpoints in docs/design/api.md §2.8. Owner: Hưng Phan.
 */
import type { CurrentUserProfile } from '@/components/providers/auth-provider';
import { buildAreaUrl } from '@/lib/area-url';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type NotificationArea = 'BUYER' | 'SELLER' | 'ADMIN';
export type NotificationTargetType =
  | 'APPLICATION'
  | 'SHOP'
  | 'RFQ'
  | 'READY_ORDER'
  | 'CUSTOM_ORDER'
  | 'ARTICLE';

export interface AppNotification {
  id: string;
  /** Template code, e.g. NT-UC31-01 (docs/brd/07-notification/usecase.md). */
  template: string;
  area: NotificationArea;
  targetType: NotificationTargetType;
  targetId: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  items: AppNotification[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface UnreadCountResponse {
  count: number;
}

export interface ReadAllResponse {
  updated: number;
}

/** Exact BRD / error-codes.md messages for UC-29. */
export const NOTIFICATION_ERROR_LOAD = 'Không tải được thông báo. Vui lòng thử lại.';
export const NOTIFICATION_ERROR_READ_ALL = 'Chưa đánh dấu đã đọc được. Vui lòng thử lại.';
export const NOTIFICATION_ERROR_NOT_FOUND =
  'Không tìm thấy thông báo này hoặc bạn không có quyền xem.';

/** Window event dispatched after read/count updates so the bell and Notifications page stay in sync. */
export const NOTIFICATIONS_CHANGED_EVENT = 'vcraft:notifications-changed';

export type NotificationChange =
  | { type: 'read'; id: string; readAt: string }
  | { type: 'read-all'; readAt: string }
  | { type: 'count'; count: number; error: boolean }
  | { type: 'refresh'; failedReadId?: string };

export type NotificationsChangedDetail = NotificationChange & { userId: string };

export function notifyNotificationsChanged(detail: NotificationsChangedDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<NotificationsChangedDetail>(NOTIFICATIONS_CHANGED_EVENT, { detail }),
  );
}

/** Validates a notification UUID before calling `/me/notifications/:id` (Alt-09). */
export function isNotificationUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** BR-8: each row carries the area of its target, so an artisan can tell buying from selling. */
export const AREA_LABEL: Record<NotificationArea, string> = {
  BUYER: 'Mua hàng',
  SELLER: 'Bán hàng',
  ADMIN: 'Quản trị',
};

/** Full Notifications page route for the current account. */
export function notificationsPageHref(
  user?: Pick<CurrentUserProfile, 'accountType'> | null,
): string {
  if (user && (user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN')) {
    return buildAreaUrl('ADMIN', '/notifications');
  }
  return '/notifications';
}

/**
 * Direct notification link (`/notifications/{id}` or `/admin/notifications/{id}`).
 * Bell and Notifications page clicks go here so session expiry preserves the chosen notification (AC-12).
 */
export function notificationDetailHref(
  id: string,
  user?: Pick<CurrentUserProfile, 'accountType'> | null,
): string {
  const encoded = encodeURIComponent(id);
  if (user && (user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN')) {
    return buildAreaUrl('ADMIN', `/notifications/${encoded}`);
  }
  return `/notifications/${encoded}`;
}

/**
 * Target screen after opening a notification ("Danh mục thông báo", BR-3, BR-8).
 * Routes for pages owned by other modules that are not implemented yet stay at their planned paths.
 */
export function notificationHref(n: AppNotification): string {
  const id = encodeURIComponent(n.targetId);
  switch (n.targetType) {
    case 'READY_ORDER':
      return n.area === 'SELLER'
        ? buildAreaUrl('SELLER', `/orders/${id}`)
        : buildAreaUrl('BUYER', `/orders/${id}`);
    case 'CUSTOM_ORDER':
      return n.area === 'SELLER'
        ? buildAreaUrl('SELLER', `/custom-orders/${id}`)
        : buildAreaUrl('BUYER', `/custom-orders/${id}`);
    case 'RFQ':
      return n.area === 'SELLER'
        ? buildAreaUrl('SELLER', `/invitations/${id}`)
        : buildAreaUrl('BUYER', `/rfqs/${id}`);
    case 'APPLICATION':
      return n.area === 'ADMIN'
        ? buildAreaUrl('ADMIN', `/moderation/applications/${id}`)
        : buildAreaUrl('BUYER', '/become-seller');
    case 'SHOP':
      return n.area === 'ADMIN'
        ? buildAreaUrl('ADMIN', `/moderation/shop-changes/${id}`)
        : buildAreaUrl('SELLER', '/shop#shop-change');
    case 'ARTICLE':
      return n.area === 'SELLER'
        ? buildAreaUrl('SELLER', `/news/${id}`)
        : buildAreaUrl('BUYER', `/news/${id}`);
    default:
      return notificationsPageHref(n.area === 'ADMIN' ? { accountType: 'ADMIN' } : null);
  }
}

/** Panel body preview: max 100 characters, appending "…" when truncated (BRD Data Fields). */
export function truncateNotificationBody(body: string, max = 100): string {
  const chars = Array.from(body);
  if (chars.length <= max) return body;
  return `${chars.slice(0, Math.max(1, max - 1)).join('').trimEnd()}…`;
}

const fullDateTimeParts = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

function formatVietnamDateTime(time: number): string {
  const parts = fullDateTimeParts.formatToParts(time);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}

/**
 * BRD Data Fields:
 * - < 1 min: "Vừa xong"
 * - < 60 min: "{n} phút trước"
 * - < 24 h: "{n} giờ trước"
 * - >= 24 h: dd/MM/yyyy HH:mm in Asia/Ho_Chi_Minh
 */
export function formatNotificationTime(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  const diffMs = Math.max(0, now - time);
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 1) return 'Vừa xong';
  if (diffMinutes < 60) return `${diffMinutes} phút trước`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  return formatVietnamDateTime(time);
}

export type DayGroup = 'today' | 'yesterday' | 'earlier';
export const DAY_GROUP_LABEL: Record<DayGroup, string> = {
  today: 'Hôm nay',
  yesterday: 'Hôm qua',
  earlier: 'Trước đó',
};

export function dayGroup(iso: string, now = Date.now()): DayGroup {
  const day = dayKey.format(Date.parse(iso));
  if (day === dayKey.format(now)) return 'today';
  if (day === dayKey.format(now - 86_400_000)) return 'yesterday';
  return 'earlier';
}
