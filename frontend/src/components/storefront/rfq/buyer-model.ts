import type { RfqDeliveryInput } from '@/lib/rfq-draft';
import type { CustomCancelView } from '@/lib/orders';

export interface DeliveryRecipient extends RfqDeliveryInput {
  fullName: string;
  provinceName: string;
  wardName: string;
}

export interface Asset {
  id: string;
  url: string;
  thumbnailUrl: string | null;
}

export interface Sample {
  productId: string;
  name: string;
  thumbnailUrl: string | null;
}

export interface NamedItem {
  id: string;
  name: string;
}

export interface Recipients {
  shops: NamedItem[];
  fallbackRequired: boolean;
  sampleProductSnapshot?: Sample | null;
}

export interface BuyerEvent {
  id: string;
  actor: 'BUYER' | 'SHOP' | 'SELLER' | 'SYSTEM';
  action: string;
  fromState: string | null;
  toState: string;
  reason?: string | null;
  occurredAt: string;
}

export interface Quote {
  id: string;
  revision: number;
  unitPrice: number;
  shippingFee: number;
  leadTime: number;
  depositPercent: number;
  depositDeadlineDays: number | null;
  validUntil: string;
  terms: string | null;
  status: 'VALID' | 'EXPIRED' | 'CLOSED' | 'ACCEPTED';
  amount: number;
  depositDue: number;
}

export interface Invitation {
  id: string;
  shopName: string;
  status: 'PENDING' | 'QUOTED' | 'DECLINED';
  declineReason: string | null;
  declineNote: string | null;
  updateRequestStatus: 'PENDING' | 'EXPIRED' | 'REJECTED' | 'FULFILLED' | null;
  updateDeadline: string | null;
  quotes: Quote[];
}

export const sourceNames = {
  FROM_PRODUCT: 'Từ sản phẩm',
  DIRECT_SHOP: 'Gửi riêng cho xưởng',
  BROADCAST_CATEGORY: 'Gửi chung theo phân loại',
};

export interface RequestSnapshot {
  id: string;
  code: string;
  source: keyof typeof sourceNames;
  targetShopId: string | null;
  sampleProductId: string | null;
  sampleProductSnapshot: Sample | null;
  categoryId: string | null;
  categoryName: string | null;
  recipientSnapshot?: DeliveryRecipient | null;
  specifications: string;
  quantity: number;
  unit: string;
  deliveryMethod: 'PICKUP' | 'SHOP_DELIVERY';
  desiredDate: string | null;
  deadline: string | null;
  assets: Asset[];
}

export interface BuyerRfq extends RequestSnapshot {
  status: 'DRAFT' | 'SENT' | 'RECEIVING_QUOTES' | 'ACCEPTED' | 'CANCELLED' | 'EXPIRED';
  shopName: string | null;
  extensionCount: number;
  expiredReason: string | null;
  cancelReason: string | null;
  orderId: string | null;
  orderState: string | null;
  quoteCount: number;
  invitations: Invitation[];
  events: BuyerEvent[];
}

export interface BuyerOrder {
  id: string;
  code: string;
  state:
    'PENDING_PRODUCTION' | 'IN_PRODUCTION' | 'SHIPPING' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED';
  paymentState: 'UNPAID' | 'DEPOSIT_PAID' | 'PAID' | 'REFUNDED';
  shopName: string;
  deliveryMethod: 'PICKUP' | 'SHOP_DELIVERY';
  amount: number;
  depositDue: number;
  depositDueAt: string | null;
  createdAt: string;
  rfqCode?: string;
  quantity?: number;
  unit?: string;
}

export interface BuyerOrderDetail extends BuyerOrder, CustomCancelView {
  recipientSnapshot?: Partial<DeliveryRecipient> | null;
  role: 'buyer' | 'seller';
  shippingNote: string | null;
  deliveredAt: string | null;
  balanceCollectedAt: string | null;
  rfq: RequestSnapshot | null;
  quote: Quote | null;
  events: BuyerEvent[];
}

export const labels: Record<string, string> = {
  DRAFT: 'Nháp',
  SENT: 'Đã gửi',
  RECEIVING_QUOTES: 'Đang nhận báo giá',
  ACCEPTED: 'Đã chấp nhận',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Hết hạn',
  PENDING_PRODUCTION: 'Chờ sản xuất',
  IN_PRODUCTION: 'Đang sản xuất',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  COMPLETED: 'Hoàn tất',
  PENDING: 'Chưa phản hồi',
  QUOTED: 'Đã báo giá',
  DECLINED: 'Không nhận',
  CANNOT_MAKE_DESIGN: 'Không làm được mẫu',
  INSUFFICIENT_CAPACITY: 'Không đủ năng lực sản xuất',
  TIGHT_DEADLINE: 'Không kịp thời hạn',
  OTHER: 'Lý do khác',
  RESPONSE_TIMEOUT: 'Quá hạn phản hồi',
  SHOP_DECLINED: 'Xưởng không nhận',
  ALL_SHOPS_DECLINED: 'Tất cả xưởng không nhận',
  DEADLINE_PASSED: 'Hết hạn nhận báo giá',
  ALL_QUOTES_EXPIRED: 'Mọi báo giá đã hết hiệu lực',
  VALID: 'Còn hiệu lực',
  CLOSED: 'Đã đóng',
  BUYER: 'Bạn',
  SHOP: 'Xưởng',
  SELLER: 'Xưởng',
  SYSTEM: 'Hệ thống',
};

/** All date-only controls and 23:59 deadlines follow the Vietnamese calendar, not the host zone. */
export function dayVN(date: number | string, offset = 0) {
  const ms = typeof date === 'number' ? date : Date.parse(date);
  return new Date(ms + (7 + offset * 24) * 3_600_000).toISOString().slice(0, 10);
}

export function validDeadline(value: string, now: number) {
  return value >= dayVN(now, 1) && value <= dayVN(now, 30);
}

export function processing(status: BuyerRfq['status']) {
  return status === 'SENT' || status === 'RECEIVING_QUOTES';
}

export function updatePending(invitation: Invitation, now: number) {
  return (
    invitation.updateRequestStatus === 'PENDING' &&
    (!invitation.updateDeadline || Date.parse(invitation.updateDeadline) > now)
  );
}

export function requestHint(rfq: BuyerRfq, now: number) {
  if (rfq.status === 'EXPIRED' && rfq.invitations.some((i) => updatePending(i, now))) {
    return 'Đang chờ cập nhật giá';
  }
  if (processing(rfq.status)) {
    if (!rfq.deadline || Date.parse(rfq.deadline) > now) return 'Chờ báo giá';
    const hasQuote = rfq.invitations.some((i) => quoteActions(rfq, i, now)?.valid);
    return hasQuote ? 'Chờ Buyer lựa chọn' : 'Đã đóng nhận báo giá';
  }
  return rfq.expiredReason ? labels[rfq.expiredReason] : null;
}

export function canExtend(rfq: BuyerRfq) {
  return (
    rfq.status === 'EXPIRED' &&
    rfq.source !== 'BROADCAST_CATEGORY' &&
    rfq.expiredReason === 'RESPONSE_TIMEOUT' &&
    rfq.extensionCount === 0
  );
}

export function canClone(rfq: BuyerRfq) {
  return (
    rfq.status === 'EXPIRED' ||
    rfq.status === 'CANCELLED' ||
    (rfq.status === 'ACCEPTED' && rfq.orderState === 'CANCELLED')
  );
}

/** Only the latest revision is actionable. The RFQ deadline does not shorten a quote's validity. */
export function quoteActions(rfq: BuyerRfq, invitation: Invitation, now: number) {
  const quote = invitation.quotes[0];
  if (!quote) return null;
  const expired =
    quote.status === 'EXPIRED' || (quote.status === 'VALID' && Date.parse(quote.validUntil) <= now);
  const valid =
    processing(rfq.status) && quote.status === 'VALID' && Date.parse(quote.validUntil) > now;
  const canUpdate =
    expired &&
    (processing(rfq.status) || rfq.status === 'EXPIRED') &&
    (!invitation.updateRequestStatus || invitation.updateRequestStatus === 'FULFILLED');
  return { quote, expired, valid, canAccept: valid, canUpdate };
}

/** UC-20 Alt-06: the order still waits for its deposit; it can be paid until `depositDueAt`. */
export function depositState(
  order: Pick<BuyerOrder, 'state' | 'paymentState' | 'depositDue' | 'depositDueAt'>,
  now: number,
) {
  const waiting =
    order.state === 'PENDING_PRODUCTION' && order.paymentState === 'UNPAID' && order.depositDue > 0;
  const canPay = waiting && !!order.depositDueAt && Date.parse(order.depositDueAt) > now;
  return { waiting, canPay };
}

export function compareInvitations(invitations: Invitation[], key: 'amount' | 'leadTime') {
  return [...invitations].sort(
    (a, b) => (a.quotes[0]?.[key] ?? Infinity) - (b.quotes[0]?.[key] ?? Infinity),
  );
}
