/**
 * Notification centre data (UC-29). Shapes follow docs/design/data-dictionary.md (`notifications`)
 * and the endpoints in docs/design/api.md §2.8. Owner: Hưng Phan.
 */
import { buildAreaUrl } from '@/lib/area-url';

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
  /** Human code of the target when the API sends one (MH-2026-0042, YC-…, DR-…). */
  targetCode?: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

/** BR-8: each row carries the area of its target, so an artisan can tell buying from selling. */
export const AREA_LABEL: Record<NotificationArea, string> = {
  BUYER: 'Mua hàng',
  SELLER: 'Bán hàng',
  ADMIN: 'Quản trị',
};

/** Where clicking a notification goes. Routes follow the Plan's page list; adjust when pages land. */
export function notificationHref(n: AppNotification): string {
  const id = encodeURIComponent(n.targetId);
  switch (n.targetType) {
    case 'READY_ORDER':
      return n.area === 'SELLER' ? `/seller/orders/${id}` : `/orders/${id}`;
    case 'CUSTOM_ORDER':
      return n.area === 'SELLER' ? `/seller/custom-orders/${id}` : `/custom-orders/${id}`;
    case 'RFQ':
      return n.area === 'SELLER' ? `/seller/invitations/${id}` : `/rfqs/${id}`;
    case 'APPLICATION':
      return n.area === 'ADMIN' ? buildAreaUrl('ADMIN', `/moderation/applications/${id}`) : '/become-seller';
    case 'SHOP':
      return n.area === 'ADMIN' ? buildAreaUrl('ADMIN', `/moderation/shop-changes/${id}`) : '/seller/shop';
    case 'ARTICLE':
      return n.area === 'SELLER' ? `/seller/news/${id}` : `/news/${id}`;
    default:
      return '/notifications';
  }
}

const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' });
const timeFmt = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const dateFmt = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

/** "Vừa xong", "12 phút trước", "3 giờ trước", then "Hôm qua 14:20", then "26/11". Times in UTC+7. */
export function formatNotificationTime(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  const minutes = Math.round((now - time) / 60_000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  const group = dayGroup(iso, now);
  if (group === 'today') return rtf.format(-Math.round(minutes / 60), 'hour');
  if (group === 'yesterday') return `Hôm qua ${timeFmt.format(time)}`;
  return dateFmt.format(time);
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

/**
 * DEVELOPMENT ONLY. Used while GET /me/notifications is not implemented yet (the API answers 404),
 * so the panel can be reviewed with realistic content. Titles follow the NT-UC* catalogue.
 */
export function demoNotifications(areas: NotificationArea[], now = Date.now()): AppNotification[] {
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const all: AppNotification[] = [
    {
      id: 'demo-1', template: 'NT-UC31-01', area: 'SELLER', targetType: 'READY_ORDER', targetId: 'demo-order-42',
      targetCode: 'MH-2026-0042', title: 'Có đơn mua hàng mới',
      body: 'Nguyễn Minh An đặt 2 × Đèn thả mây đan mắt cáo D40, thanh toán ZaloPay. Xác nhận trong 72 giờ.',
      readAt: null, createdAt: ago(6),
    },
    {
      id: 'demo-2', template: 'NT-UC19-01', area: 'BUYER', targetType: 'RFQ', targetId: 'demo-rfq-7',
      targetCode: 'YC-2026-0007', title: 'Có báo giá mới cho yêu cầu của bạn',
      body: 'Xưởng Giỏ Cói Mai báo 1.850.000 ₫ cho 10 giỏ cói có nắp, làm trong 12 ngày.',
      readAt: null, createdAt: ago(48),
    },
    {
      id: 'demo-3', template: 'NT-UC01-01', area: 'ADMIN', targetType: 'APPLICATION', targetId: 'demo-app-3',
      title: 'Có hồ sơ bán hàng mới',
      body: 'Xưởng Đan Lục Bình Hùng Phát gửi hồ sơ kèm 3 ảnh minh chứng, đang chờ duyệt.',
      readAt: null, createdAt: ago(95),
    },
    {
      id: 'demo-4', template: 'NT-UC20-05', area: 'SELLER', targetType: 'CUSTOM_ORDER', targetId: 'demo-dr-3',
      targetCode: 'DR-2026-0003', title: 'Đã nhận tiền cọc',
      body: 'Đơn đặt riêng ghế bành mây đã cọc 30%. Bạn có thể bắt đầu sản xuất và tạo lô QR.',
      readAt: null, createdAt: ago(60 * 20),
    },
    {
      id: 'demo-5', template: 'NT-UC32-01', area: 'BUYER', targetType: 'READY_ORDER', targetId: 'demo-order-38',
      targetCode: 'MH-2026-0038', title: 'Xưởng đã xác nhận đơn',
      body: 'Xưởng Phú Vinh Gia Truyền đang chuẩn bị Khay trà mây guột viền cuốn của bạn.',
      readAt: ago(60 * 22), createdAt: ago(60 * 26),
    },
    {
      id: 'demo-6', template: 'NT-UC07-01', area: 'ADMIN', targetType: 'SHOP', targetId: 'demo-change-2',
      title: 'Xưởng xin đổi tên hoặc địa chỉ',
      body: 'Xưởng Giỏ Cói Mai đề nghị dời ghim bản đồ sang Xóm Bãi, Phú Vinh.',
      readAt: ago(60 * 30), createdAt: ago(60 * 31),
    },
    {
      id: 'demo-7', template: 'NT-UC27-01', area: 'SELLER', targetType: 'ARTICLE', targetId: 'demo-news-1',
      title: 'Có tin mới từ Ban Quản lý',
      body: 'Lịch hội chợ làng nghề tháng 12 và hướng dẫn đăng ký gian trưng bày.',
      readAt: ago(60 * 50), createdAt: ago(60 * 60),
    },
    {
      id: 'demo-8', template: 'NT-UC31-03', area: 'BUYER', targetType: 'READY_ORDER', targetId: 'demo-order-31',
      targetCode: 'MH-2026-0031', title: 'Đơn đã tự hủy do quá hạn thanh toán',
      body: 'Đơn không được thanh toán trong 15 phút nên đã hủy và trả hàng về kho. Bạn có thể mua lại.',
      readAt: ago(60 * 70), createdAt: ago(60 * 75),
    },
  ];
  return all.filter((n) => areas.includes(n.area));
}
