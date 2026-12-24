import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import type { CustomCancelView } from '@/lib/orders';

export const invitationPath = '/seller/invitations';
export const orderPath = '/seller/custom-orders';
export const sourceLabels = {
  FROM_PRODUCT: 'Từ sản phẩm',
  DIRECT_SHOP: 'Gửi riêng cho xưởng',
  BROADCAST_CATEGORY: 'Gửi chung theo phân loại',
};
export const responseLabels = {
  PENDING: 'Chưa phản hồi',
  QUOTED: 'Đã báo giá',
  DECLINED: 'Không nhận',
};
export const rfqLabels = {
  SENT: 'Đã gửi',
  RECEIVING_QUOTES: 'Đang nhận báo giá',
  ACCEPTED: 'Đã chấp nhận',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Hết hạn',
};
export const declineLabels = {
  CANNOT_MAKE_DESIGN: 'Không làm được mẫu này',
  INSUFFICIENT_CAPACITY: 'Không đủ năng lực cho số lượng',
  TIGHT_DEADLINE: 'Không kịp thời gian',
  OTHER: 'Khác',
};
export const orderLabels = {
  PENDING_PRODUCTION: 'Chờ sản xuất',
  IN_PRODUCTION: 'Đang sản xuất',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
};

export type HistoryEvent = {
  id: string;
  action: string;
  actor: 'BUYER' | 'SHOP' | 'SELLER' | 'SYSTEM';
  toState: string;
  reason?: string | null;
  occurredAt: string;
};

type Region = { provinceName: string; wardName: string };
export type Recipient = {
  fullName: string;
  phone: string | null;
  provinceName?: string;
  wardName?: string;
  addressDetail?: string;
};

export type Rfq = {
  id: string;
  code: string;
  source: keyof typeof sourceLabels;
  status: keyof typeof rfqLabels;
  categoryName?: string | null;
  sampleProductSnapshot: { name: string; thumbnailUrl?: string | null } | null;
  specifications: string;
  assets: { id: string; url: string; thumbnailUrl?: string | null }[];
  quantity: number;
  unit: string;
  desiredDate: string | null;
  deadline: string;
  deliveryMethod: 'PICKUP' | 'SHOP_DELIVERY';
  recipientSnapshot?: Region | Recipient | null;
  events?: HistoryEvent[];
  orderId?: string | null;
  cancelReason?: string | null;
};

export type Quote = {
  id: string;
  revision: number;
  status: 'VALID' | 'EXPIRED' | 'CLOSED' | 'ACCEPTED';
  unitPrice: number;
  shippingFee: number;
  amount: number;
  leadTime: number;
  depositPercent: number;
  depositDeadlineDays: number | null;
  depositDue: number;
  validUntil: string;
  terms: string | null;
};

export type Invitation = {
  id: string;
  status: keyof typeof responseLabels;
  shopStatus: 'ACTIVE' | 'PAUSED' | 'PREPARING';
  updateRequestStatus: 'PENDING' | 'FULFILLED' | 'REJECTED' | 'EXPIRED' | null;
  updateDeadline: string | null;
  declineReason: keyof typeof declineLabels | null;
  declineNote: string | null;
  quotes: Quote[];
  rfq: Rfq;
};

export type OrderSummary = {
  id: string;
  code: string;
  state: keyof typeof orderLabels;
  paymentState: 'PAID' | 'UNPAID' | 'DEPOSIT_PAID' | 'REFUNDED';
  amount: number;
  depositDue: number;
  depositDueAt: string | null;
  createdAt: string;
  rfqCode: string;
  quantity: number;
  unit: string;
};

export type CustomOrder = OrderSummary &
  CustomCancelView & {
    role: 'seller' | 'buyer';
    shopName: string;
    deliveryMethod: Rfq['deliveryMethod'];
    recipientSnapshot: Recipient;
    shippingNote: string | null;
    balanceCollectedAt: string | null;
    rfq: Rfq | null;
    quote: Quote | null;
    events: HistoryEvent[];
  };

export function isUpdatePending(invitation: Invitation, now: number) {
  return (
    invitation.updateRequestStatus === 'PENDING' &&
    !!invitation.updateDeadline &&
    Date.parse(invitation.updateDeadline) > now &&
    !['ACCEPTED', 'CANCELLED'].includes(invitation.rfq.status)
  );
}

export function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 30_000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  return now;
}

// Keep the previous page while filtering, but never across accounts or detail routes.
export function useSellerData<T>(path: string) {
  const { user } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const scope = user?.id + ':' + path.split('?')[0];
  const key = scope + ':' + path + ':' + attempt;
  const [result, setResult] = useState<{
    scope: string;
    key: string;
    data?: T;
    denied?: boolean;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    apiFetch<T>(path, { signal, cache: 'no-store' })
      .then((data) => {
        if (!signal.aborted) setResult({ key, scope, data });
      })
      .catch((error: unknown) => {
        if (!signal.aborted)
          setResult({
            key,
            scope,
            denied: error instanceof ApiError && [403, 404].includes(error.status),
          });
      });
    return () => controller.abort();
  }, [path, key, scope]);

  return {
    data: result?.scope === scope ? result.data : undefined,
    loading: result?.key !== key,
    denied: result?.key === key && !!result.denied,
    reload: () => setAttempt((n) => n + 1),
    deny: () => setResult({ key, scope, denied: true }),
  };
}
