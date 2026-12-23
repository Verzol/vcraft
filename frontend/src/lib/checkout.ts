/** UC-31 checkout: API calls, types and labels. */
import { apiFetch } from './api-client';

export type DeliveryMethod = 'PICKUP' | 'SHOP_DELIVERY';
export type PaymentMethod = 'COD' | 'ZALOPAY';

export interface CheckoutItem {
  productId: string;
  name: string;
  slug: string;
  image: string | null;
  price: number;
  quantity: number;
  availableQty: number;
  lineTotal: number;
}

export interface DeliveryOption {
  method: DeliveryMethod;
  fee: number;
}

export interface CheckoutPreview {
  shop: { id: string; name: string; slug: string; address: string };
  items: CheckoutItem[];
  subtotal: number;
  deliveryOptions: DeliveryOption[];
  buyer: { fullName: string; phone: string | null };
}

export interface RecipientInput {
  fullName: string;
  phone: string;
  provinceCode?: string;
  wardCode?: string;
  addressDetail?: string;
}

export interface OrderView {
  id: string;
  code: string;
  state: string;
  paymentState: 'UNPAID' | 'PAID' | 'REFUNDED' | 'DEPOSIT_PAID';
  paymentMethod: 'COD' | 'ZALOPAY' | 'VNPAY' | null;
  deliveryMethod: DeliveryMethod | 'GHN';
  subtotal: number;
  shippingFee: number;
  amount: number;
  note: string | null;
  recipient: RecipientInput & { provinceName?: string; wardName?: string };
  shop: { id: string; name: string; slug: string; address: string };
  lines: {
    id: string;
    productId: string | null;
    name: string;
    /** Null when the product is no longer public: show the snapshot without a link (UC-32 BR-13). */
    slug: string | null;
    image: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    /** Kept off sale as damaged when the workshop cancelled (UC-33 BR-3). */
    damagedQty: number;
  }[];
  createdAt: string;
  paymentDueAt: string | null;
  confirmDueAt: string | null;
  payment: {
    status: 'INITIATED' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED';
    createdAt: string;
  } | null;
  minutesLeft: number | null;
  cancelReason: string | null;
  deliveredAt: string | null;
  autoCompleteAt: string | null;
  refund: { state: 'PENDING' | 'SUCCEEDED' | 'FAILED'; amount: number } | null;
  history: OrderHistoryItem[];
  role: 'buyer' | 'seller';
  allowedActions: OrderAction[];
  /** UC-33 BR-1: the viewer may cancel the order now. */
  canCancel: boolean;
}

export type OrderAction =
  'CONFIRM' | 'REJECT' | 'START_DELIVERY' | 'MARK_DELIVERED' | 'CONFIRM_RECEIVED';

export interface OrderHistoryItem {
  action: string;
  fromState: string | null;
  toState: string;
  actor: 'BUYER' | 'SHOP' | 'SYSTEM';
  reason: string | null;
  occurredAt: string;
}

export interface CheckoutResult {
  order: OrderView;
  payUrl: string | null;
  paymentError: { code: string; message: string } | null;
}

export interface Province {
  code: string;
  name: string;
  wards: [string, string][];
}

export const ERR_ITEMS_UNAVAILABLE = 'ERR-UC31-01';
export const ERR_INVALID_RECIPIENT = 'ERR-UC31-02';
export const ERR_DELIVERY_CHANGED = 'ERR-UC31-03';
export const ERR_PRICE_CHANGED = 'ERR-UC31-04';
export const ERR_GATEWAY_DOWN = 'ERR-UC31-06';
export const ERR_CANNOT_RETRY = 'ERR-UC31-09';

export const DELIVERY_LABEL: Record<string, string> = {
  PICKUP: 'Nhận tại xưởng',
  SHOP_DELIVERY: 'Xưởng tự giao',
  GHN: 'Giao qua GHN',
};

export const PAYMENT_LABEL: Record<string, string> = {
  COD: 'Thanh toán khi nhận hàng (COD)',
  ZALOPAY: 'ZaloPay',
  VNPAY: 'VNPay',
};

export const ORDER_STATE_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PENDING_CONFIRM: 'Chờ xác nhận',
  PREPARING: 'Đang chuẩn bị',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã hủy',
};

export const PAYMENT_STATE_LABEL: Record<string, string> = {
  UNPAID: 'Chưa thanh toán',
  PAID: 'Đã thanh toán',
  REFUNDED: 'Đã hoàn tiền',
  DEPOSIT_PAID: 'Đã đặt cọc',
};

export const paymentFailedMessage = (minutes: number) =>
  `Thanh toán chưa thành công. Bạn có thể thanh toán lại trong ${minutes} phút.`;
export const paymentPendingMessage = (minutes: number) =>
  `Chưa nhận được kết quả thanh toán. Hệ thống đang kiểm tra; bạn có thể thanh toán lại trong ${minutes} phút.`;
export const VN_PHONE = /^0\d{9}$/;

export const previewCheckout = (productIds: string[]) =>
  apiFetch<CheckoutPreview>('/checkout/preview', {
    method: 'POST',
    body: { productIds },
  });

export const placeOrder = (
  body: {
    productIds: string[];
    deliveryMethod: DeliveryMethod;
    shippingFee: number;
    prices: { productId: string; price: number }[];
    paymentMethod: PaymentMethod;
    recipient: RecipientInput;
    note?: string;
  },
  idempotencyKey: string,
) =>
  apiFetch<CheckoutResult>('/checkout', {
    method: 'POST',
    body,
    idempotencyKey,
  });

export const getOrder = (id: string) => apiFetch<OrderView>(`/orders/${id}`);

export const checkPaymentStatus = (id: string) =>
  apiFetch<OrderView>(`/orders/${id}/payment-status`);

export const retryPayment = (id: string) =>
  apiFetch<{ order: OrderView; payUrl: string | null }>(`/orders/${id}/payment-retry`, {
    method: 'POST',
  });

let provincesCache: Promise<Province[]> | null = null;
/** Two-level address units (province, ward) from 2025-07-01; loaded once per visit. */
export function loadProvinces() {
  provincesCache ??= apiFetch<{ provinces: Province[] }>('/address-units')
    .then((r) => r.provinces)
    .catch((err: unknown) => {
      provincesCache = null;
      throw err;
    });
  return provincesCache;
}

export const checkoutHref = (productIds: string[]) =>
  `/checkout?items=${encodeURIComponent(productIds.join(','))}`;
export const resultHref = (orderId: string) => `/checkout/result/${orderId}`;
