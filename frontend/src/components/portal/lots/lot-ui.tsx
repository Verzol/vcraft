import Link from 'next/link';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { ApiError } from '@/lib/api-client';

export const lotsPath = '/seller/lots';
export const states = {
  IN_PROGRESS: 'Đang thực hiện',
  COMPLETED: 'Hoàn thành',
  SHIPPED: 'Đã xuất xưởng',
};
export type LotState = keyof typeof states;
export type Category = { id: string; name: string };
export type OrderLabel = { id: string; code: string };
export type Sources = {
  products: {
    id: string;
    name: string;
    visibility: 'DRAFT' | 'PUBLISHED' | 'HIDDEN';
    category: Category | null;
  }[];
  orders: OrderLabel[];
};
export type Lot = {
  id: string;
  code: string;
  name: string;
  startDate: string;
  quantity: number;
  state: LotState;
  productId: string | null;
  orderId: string | null;
  categoryId: string;
  product: { id: string; name: string } | null;
  order: OrderLabel | null;
  category: Category;
};
export type LotDetail = Lot & {
  description: string | null;
  listOnProduct: boolean;
  everCompleted: boolean;
  reopenedAt: string | null;
  qrUrl: string;
  qrDataUrl: string | null;
  canExport: boolean;
  shopStatus: 'PREPARING' | 'ACTIVE' | 'PAUSED';
  steps: {
    id: string;
    title: string;
    body: string;
    stepDate: string;
    isEdited: boolean;
    createdAt: string;
    images: { id: string; url: string; thumbnailUrl: string | null }[];
  }[];
  corrections: { id: string; stepId: string | null; body: string; createdAt: string }[];
};
export type LotsResult = {
  items: Lot[];
  page: number;
  total: number;
  totalPages: number;
  sources: Sources;
};

export const panel =
  'rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]';
export const subtext = 'text-sm text-[var(--text-secondary)]';

export function lotSource(lot: Lot) {
  return lot.product?.name ?? `Đơn đặt riêng ${lot.order?.code ?? ''}`;
}

export function dateText(iso: string) {
  return iso.slice(0, 10).split('-').reverse().join('/');
}

export function timeText(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

export function errorText(cause: unknown) {
  return cause instanceof ApiError ? cause.message : 'Không thể kết nối. Vui lòng thử lại.';
}

export function qrFailure(cause: unknown) {
  if (cause instanceof ApiError && cause.code === 'ERR-UC14-06' && cause.details?.lot) {
    return cause.details.lot as LotDetail;
  }
}

export function LotBadge({ state }: { state: LotState }) {
  const tones = { IN_PROGRESS: 'info', COMPLETED: 'success', SHIPPED: 'neutral' } as const;
  return (
    <Badge tone={tones[state]} dot>
      {states[state]}
    </Badge>
  );
}

export function LotsError({
  error,
  retry,
  detail = false,
}: {
  error: unknown;
  retry: () => void;
  detail?: boolean;
}) {
  const unavailable = error instanceof ApiError && [400, 403, 404].includes(error.status);
  if (unavailable) {
    return (
      <EmptyState
        title={
          error.status === 403
            ? detail
              ? 'Bạn không có quyền xem lô này.'
              : 'Bạn không có quyền thực hiện thao tác này.'
            : 'Không tìm thấy lô sản xuất'
        }
        description="Kiểm tra lại tài khoản và đường dẫn của bạn."
        action={
          <Link
            className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-4 text-sm text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
            href={detail ? lotsPath : '/seller'}
          >
            {detail ? 'Về danh sách lô' : 'Về Kênh Xưởng'}
          </Link>
        }
      />
    );
  }
  return (
    <EmptyState
      title={detail ? 'Không tải được thông tin lô' : 'Không tải được danh sách lô'}
      description={errorText(error)}
      action={
        <Button variant="secondary" onClick={retry}>
          Thử lại
        </Button>
      }
    />
  );
}
