import { apiFetch } from './api-client';

export type DemoDeadline = 'PAYMENT' | 'CONFIRM' | 'DEPOSIT' | 'AUTO_COMPLETE' | 'REFUND';

export interface DemoOrder {
  code: string;
  kind: 'READY' | 'CUSTOM';
  state: string;
  paymentState: string;
  shopName: string;
  buyerName: string;
  refundState: 'PENDING' | 'SUCCEEDED' | 'FAILED' | null;
  deadline: { type: DemoDeadline; dueAt: string } | null;
}

export interface DemoStatus {
  enabled: boolean;
  until: string | null;
}

export const DEADLINE_TEXT: Record<DemoDeadline, { label: string; effect: string }> = {
  PAYMENT: {
    label: 'Hạn thanh toán (15 phút)',
    effect: 'Đơn tự hủy và hàng được trả về kho.',
  },
  CONFIRM: {
    label: 'Hạn xưởng xác nhận (3 ngày)',
    effect: 'Đơn tự hủy, hàng được trả về kho và tạo khoản hoàn nếu đã trả online.',
  },
  DEPOSIT: { label: 'Hạn đặt cọc', effect: 'Đơn đặt riêng tự hủy.' },
  AUTO_COMPLETE: {
    label: 'Tự hoàn tất sau khi giao (7 ngày)',
    effect: 'Đơn chuyển sang Hoàn tất.',
  },
  REFUND: { label: 'Lần gửi hoàn tiền kế tiếp', effect: 'Hệ thống gửi lại lệnh hoàn tiền ngay.' },
};

const orderPath = (code: string) => `/admin/demo/orders/${encodeURIComponent(code.trim())}`;

export const getDemoStatus = () => apiFetch<DemoStatus>('/admin/demo');
export const setDemoMode = (enabled: boolean) =>
  apiFetch<DemoStatus>('/admin/demo', { method: 'PUT', body: { enabled } });
export const getDemoOrder = (code: string) => apiFetch<DemoOrder>(orderPath(code));
export const fastForwardOrder = (code: string) =>
  apiFetch<{ before: DemoOrder; after: DemoOrder }>(`${orderPath(code)}/fast-forward`, {
    method: 'POST',
  });
