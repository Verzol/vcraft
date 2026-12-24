/** UC-32, UC-33 API client: order lists, state changes and cancels for the buyer and the workshop. */
import { apiFetch } from './api-client';
import type { OrderAction, OrderView } from './checkout';

export type OrderRole = 'buyer' | 'seller';

export interface OrderSummary {
  id: string;
  code: string;
  createdAt: string;
  itemCount: number;
  amount: number;
  deliveryMethod: string;
  paymentMethod: string | null;
  state: string;
  paymentState: string;
  confirmDueAt: string | null;
  shop: { id: string; name: string; slug: string };
  firstItem: { name: string; image: string | null } | null;
  otherItemCount: number;
  /** Time of the latest history step. */
  updatedAt: string;
  /** Workshop list only. */
  recipientName?: string;
  area?: string | null;
  hasNote?: boolean;
}

export interface OrderPage {
  items: OrderSummary[];
  nextCursor: string | null;
}

export const ERR_STATE_CHANGED = 'ERR-UC32-01';
export const ERR_INVALID_REASON = 'ERR-UC32-02';
export const ERR_INVALID_TRANSITION = 'ERR-UC32-03';
export const ERR_CASH_NOT_CONFIRMED = 'ERR-UC32-04';
export const ERR_ORDER_NOT_FOUND = 'ERR-UC32-05';
export const ERR_NOT_CANCELLABLE = 'ERR-UC33-01';
export const ERR_CANCEL_STATE_CHANGED = 'ERR-UC33-02';
export const ERR_CANCEL_REASON = 'ERR-UC33-03';
export const ERR_CANCEL_NOT_ALLOWED = 'ERR-UC33-05';
export const ERR_RESTOCK_QTY = 'ERR-UC33-07';
export const LOAD_ERROR = 'Không tải được đơn hàng. Vui lòng thử lại.';
export const REASON_MIN = 10;
export const REASON_MAX = 500;

/** Filter order on both lists (UC-32 Data Fields "Lọc trạng thái"). */
export const ORDER_FILTERS = [
  'PENDING_PAYMENT',
  'PENDING_CONFIRM',
  'PREPARING',
  'SHIPPING',
  'DELIVERED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
] as const;

export const STATE_TONE: Record<string, 'neutral' | 'success' | 'info' | 'warning' | 'danger'> = {
  PENDING_PAYMENT: 'warning',
  PENDING_CONFIRM: 'warning',
  PREPARING: 'info',
  SHIPPING: 'info',
  DELIVERED: 'info',
  COMPLETED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'danger',
};

/** History lines (UC-32 "Lịch sử trạng thái"). */
export const HISTORY_LABEL: Record<string, string> = {
  CREATED: 'Đặt hàng',
  PAID: 'Thanh toán thành công',
  PAYMENT_EXPIRED: 'Hủy do quá hạn thanh toán',
  CONFIRM: 'Xác nhận đơn',
  REJECT: 'Từ chối đơn',
  START_DELIVERY: 'Bắt đầu giao',
  MARK_DELIVERED: 'Đã giao',
  CONFIRM_RECEIVED: 'Xác nhận đã nhận hàng',
  CONFIRM_EXPIRED: 'Hủy do xưởng không xác nhận trong 3 ngày',
  AUTO_COMPLETED: 'Tự hoàn tất sau 7 ngày',
  REFUNDED: 'Đã hoàn tiền',
  REFUND_FAILED: 'Hoàn tiền chưa thành công',
  LATE_PAYMENT: 'Nhận tiền sau khi đơn đã hủy',
  BUYER_CANCEL: 'Người mua hủy đơn',
  SHOP_CANCEL: 'Xưởng hủy đơn',
  DAMAGED: 'Hàng hư hỏng',
  CANCELLED: 'Hủy đơn',
};

/** History steps of a custom order that its state alone would not explain (UC-22, UC-33). */
export const CUSTOM_HISTORY_LABEL: Record<string, string> = {
  DEPOSIT_PAID: 'Người mua đã đặt cọc',
  DEPOSIT_EXPIRED: 'Tự hủy do quá hạn đặt cọc',
  BALANCE_COLLECTED: 'Xưởng xác nhận đã thu đủ tiền',
  BUYER_CANCEL: 'Người mua hủy đơn',
  SHOP_CANCEL: 'Xưởng hủy đơn',
  CANCEL_REQUESTED: 'Người mua yêu cầu hủy',
  CANCEL_WITHDRAWN: 'Người mua rút yêu cầu hủy',
  CANCEL_APPROVED: 'Xưởng đồng ý yêu cầu hủy',
  CANCEL_REJECTED: 'Xưởng từ chối yêu cầu hủy',
  LATE_PAYMENT: 'Nhận tiền sau khi đơn đã hủy',
  REFUNDED: 'Đã hoàn tiền',
  REFUND_FAILED: 'Hoàn tiền chưa thành công',
};

export const ACTOR_LABEL = {
  BUYER: 'Người mua',
  SHOP: 'Xưởng',
  SYSTEM: 'Hệ thống',
} as const;

export const orderHref = (role: OrderRole, id: string) =>
  role === 'seller' ? `/seller/orders/${id}` : `/orders/${id}`;
export const listHref = (role: OrderRole) => (role === 'seller' ? '/seller/orders' : '/orders');

export function listOrders(
  role: OrderRole,
  filter: { state?: string; q?: string; cursor?: string },
) {
  const params = new URLSearchParams({ role });
  if (filter.state) params.set('state', filter.state);
  if (filter.q) params.set('q', filter.q);
  if (filter.cursor) params.set('cursor', filter.cursor);
  return apiFetch<OrderPage>(`/orders?${params.toString()}`);
}

export const changeOrder = (
  id: string,
  body: {
    action: OrderAction;
    fromState: string;
    reason?: string;
    cashCollected?: boolean;
  },
) => apiFetch<OrderView>(`/orders/${id}/transitions`, { method: 'POST', body });

/** UC-33: `lines` only when the workshop cancels a preparing order. */
export const cancelOrder = (
  id: string,
  body: { fromState: string; reason?: string; lines?: { lineId: string; restockQty: number }[] },
) => apiFetch<OrderView>(`/orders/${id}/cancel`, { method: 'POST', body });

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

/** "Vừa xong", "5 phút trước", "2 giờ trước", "3 ngày trước". */
export function ago(iso: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
}

/** Short payment method names for list rows. */
export const PAYMENT_SHORT: Record<string, string> = {
  COD: 'COD',
  ZALOPAY: 'ZaloPay',
  VNPAY: 'VNPay',
};

/** Less than a day left, or already past: shown in red, not amber. */
export const deadlineUrgent = (iso: string, now: number) =>
  new Date(iso).getTime() - now < 24 * 3_600_000;

/** "Còn 2 ngày 5 giờ" for the 3-day confirm window; "Đã quá hạn" once it passed. */
export function timeLeft(iso: string, now: number) {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return 'Đã quá hạn';
  const hours = Math.floor(ms / 3_600_000);
  const days = Math.floor(hours / 24);
  if (days > 0) return `Còn ${days} ngày ${hours % 24}h`;
  if (hours > 0) return `Còn ${hours} giờ`;
  return `Còn ${Math.max(1, Math.ceil(ms / 60_000))} phút`;
}

/** One milestone of a ready order, shown as a dot in lists and a step in the detail workflow. */
export interface Milestone {
  key: string;
  label: string;
  /** order_events.action values that complete this milestone. */
  actions: string[];
}

/** UC-32 BR-1, BR-5: online orders add "Thanh toán"; pickup orders skip "Bắt đầu giao". */
export function milestones(deliveryMethod: string, paymentMethod: string | null): Milestone[] {
  const pickup = deliveryMethod === 'PICKUP';
  const online = !!paymentMethod && paymentMethod !== 'COD';
  return [
    { key: 'ORDERED', label: 'Đặt hàng', actions: ['CREATED'] },
    ...(online ? [{ key: 'PAID', label: 'Thanh toán', actions: ['PAID'] }] : []),
    { key: 'CONFIRMED', label: 'Xưởng xác nhận', actions: ['CONFIRM'] },
    ...(pickup ? [] : [{ key: 'SHIPPING', label: 'Bắt đầu giao', actions: ['START_DELIVERY'] }]),
    {
      key: 'DELIVERED',
      label: pickup ? 'Bàn giao tại xưởng' : 'Đã giao',
      actions: ['MARK_DELIVERED'],
    },
    { key: 'COMPLETED', label: 'Hoàn tất', actions: ['CONFIRM_RECEIVED', 'AUTO_COMPLETED'] },
  ];
}

/** Milestone reached by each live state; REJECTED and CANCELLED are endings, not milestones. */
const REACHED: Record<string, (online: boolean) => string> = {
  PENDING_PAYMENT: () => 'ORDERED',
  PENDING_CONFIRM: (online) => (online ? 'PAID' : 'ORDERED'),
  PREPARING: () => 'CONFIRMED',
  SHIPPING: () => 'SHIPPING',
  DELIVERED: () => 'DELIVERED',
  COMPLETED: () => 'COMPLETED',
};

/** How many milestones are done for a state; null for an order that ended early. */
export function doneCount(
  state: string,
  deliveryMethod: string,
  paymentMethod: string | null,
): number | null {
  const reached = REACHED[state];
  if (!reached) return null;
  const online = !!paymentMethod && paymentMethod !== 'COD';
  return milestones(deliveryMethod, paymentMethod).findIndex((m) => m.key === reached(online)) + 1;
}

/** Endings drawn in red after the last milestone reached. */
export const ENDING_ACTIONS = [
  'REJECT',
  'CONFIRM_EXPIRED',
  'PAYMENT_EXPIRED',
  'BUYER_CANCEL',
  'SHOP_CANCEL',
  'CANCELLED',
];

/** UC-33 part of `GET /custom-orders/{id}`. */
export interface CustomCancelView {
  canCancel: boolean;
  canRequestCancel: boolean;
  cancelRequest: {
    id: string;
    state: 'PENDING_SHOP' | 'SHOP_APPROVED' | 'SHOP_REJECTED' | 'WITHDRAWN' | 'AUTO_CLOSED';
    reason: string;
    depositHandling: 'KEEP' | 'REFUND' | null;
    decisionReason: string | null;
    createdAt: string;
  } | null;
  refund: { state: 'PENDING' | 'SUCCEEDED' | 'FAILED'; amount: number } | null;
}

export const cancelCustomOrder = (id: string, body: { fromState: string; reason?: string }) =>
  apiFetch<unknown>(`/orders/${id}/cancel`, { method: 'POST', body });

export const requestCancel = (id: string, reason: string) =>
  apiFetch<unknown>(`/orders/${id}/cancel-requests`, { method: 'POST', body: { reason } });

export const withdrawCancelRequest = (id: string, requestId: string) =>
  apiFetch<unknown>(`/orders/${id}/cancel-requests/${requestId}/withdraw`, {
    method: 'POST',
    body: {},
  });

export const resolveCancelRequest = (
  id: string,
  requestId: string,
  body: { decision: 'APPROVE' | 'REJECT'; depositHandling?: 'KEEP' | 'REFUND'; reason?: string },
) =>
  apiFetch<unknown>(`/orders/${id}/cancel-requests/${requestId}/resolve`, { method: 'POST', body });
