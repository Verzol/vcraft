'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AuthGate } from '@/components/account/area-gate';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatVnd } from '@/lib/catalog-data';
import { DELIVERY_LABEL } from '@/lib/checkout';
import { formatDate } from '@/lib/orders';
import {
  dayVN,
  labels,
  sourceNames,
  type BuyerEvent,
  type Quote,
  type RequestSnapshot,
  type Sample,
} from './buyer-model';

export const panel =
  'min-w-0 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-surface)] p-5 sm:p-7';
export const heading = 'font-display text-xl font-semibold tracking-tight';
export const hint = 'text-sm leading-relaxed text-[var(--text-secondary)]';
export const linkStyle =
  'inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[var(--brand-bamboo)] hover:underline';
export const primaryLink =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]';

export function BuyerArea({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <AuthGate disallowAdmin>
      <div
        key={user?.id}
        className="mx-auto max-w-[var(--page-max)] space-y-6 px-4 pt-7 pb-10 [overflow-wrap:anywhere] sm:px-6 sm:pt-10"
      >
        {children}
      </div>
    </AuthGate>
  );
}

/** Keep old rows during filtering, but never let an old response replace a newer one. */
export function useBuyerData<T>(path: string) {
  const [attempt, setAttempt] = useState(0);
  const key = path + '|' + attempt;
  const [result, setResult] = useState<{ key: string; data?: T; error?: ApiError }>({ key: '' });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void apiFetch<T>(path, { signal, cache: 'no-store' }).then(
      (data) => {
        if (!signal.aborted) setResult({ key, data });
      },
      (err: unknown) => {
        if (signal.aborted) return;
        const error =
          err instanceof ApiError
            ? err
            : new ApiError(500, 'ERR-UC21-02', 'Chưa tải được dữ liệu. Vui lòng thử lại.');
        setResult({ key, error });
      },
    );
    return () => controller.abort();
  }, [key, path]);
  return {
    data: result.data,
    error: result.key === key ? result.error : undefined,
    loading: result.key !== key,
    reload: () => setAttempt((x) => x + 1),
  };
}

export function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const interval = window.setInterval(refresh, 15_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return now;
}

export function AccessError() {
  return (
    <EmptyState
      title="Không tìm thấy nội dung này hoặc bạn không có quyền xem."
      description="ERR-UC21-01"
      action={
        <Link href="/rfqs" className={linkStyle}>
          Về yêu cầu báo giá
        </Link>
      }
    />
  );
}

export function LoadState({ error, reload }: { error?: ApiError; reload: () => void }) {
  if (!error) return <LoadingState size="section" label="Đang tải dữ liệu" />;
  if (error.status === 403 || error.status === 404) return <AccessError />;
  return (
    <div className="space-y-3">
      <Alert title="Chưa tải được dữ liệu. Vui lòng thử lại." tone="danger">
        ERR-UC21-02
      </Alert>
      <Button type="button" variant="secondary" onClick={reload}>
        Thử lại
      </Button>
    </div>
  );
}

export function useBuyerAction(reload: () => void) {
  const { toast } = useToastStack();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const pending = useRef(false);
  const run = async (operation: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) setDenied(true);
      else if (!(error instanceof ApiError && error.status === 401)) {
        toast({
          type: 'error',
          title:
            error instanceof ApiError
              ? error.message
              : 'Chưa rõ kết quả. Vui lòng kiểm tra lại trước khi thử lại.',
          description: error instanceof ApiError ? error.code : undefined,
          duration: 6000,
        });
        // This includes conflicts (a new quote or a different tab) and lost responses.
        reload();
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return { busy, denied, run };
}

export function Confirm({
  title,
  description,
  children,
  confirmLabel,
  onConfirm,
  onClose,
  busy,
  danger = false,
}: {
  title: string;
  description: string;
  children?: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  busy: boolean;
  danger?: boolean;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent title={title} description={description}>
        {children}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
            Quay lại
          </Button>
          <Button
            type="button"
            variant={danger ? 'danger' : 'primary'}
            loading={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
      <dt className="text-[var(--text-secondary)]">{name}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  );
}

export function SampleProduct({ sample }: { sample: Sample }) {
  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-3">
      {sample.thumbnailUrl && (
        <Image
          unoptimized
          width={64}
          height={64}
          className="size-16 shrink-0 rounded-[var(--radius-sm)] object-cover"
          src={sample.thumbnailUrl}
          alt={sample.name}
        />
      )}
      <div>
        <p className={hint}>Sản phẩm mẫu</p>
        <p className="font-semibold">{sample.name}</p>
      </div>
    </div>
  );
}

export function RequestInfo({ rfq }: { rfq: RequestSnapshot }) {
  return (
    <section className={panel + ' space-y-5'}>
      <h2 className={heading}>Nội dung yêu cầu</h2>
      {rfq.sampleProductSnapshot && <SampleProduct sample={rfq.sampleProductSnapshot} />}
      <p className="whitespace-pre-wrap text-base leading-relaxed">{rfq.specifications}</p>
      {!!rfq.assets?.length && (
        <div className="flex flex-wrap gap-3">
          {rfq.assets.map((asset, i) => (
            <a key={asset.id} href={asset.url} target="_blank" rel="noreferrer">
              <Image
                unoptimized
                src={asset.thumbnailUrl || asset.url}
                alt={`Ảnh mẫu ${i + 1}`}
                width={88}
                height={88}
                className="size-20 rounded-[var(--radius-sm)] object-cover"
              />
            </a>
          ))}
        </div>
      )}
      <dl className="space-y-3">
        <Fact name="Nguồn">{sourceNames[rfq.source]}</Fact>
        {rfq.categoryName && <Fact name="Phân loại">{rfq.categoryName}</Fact>}
        <Fact name="Số lượng">
          {rfq.quantity.toLocaleString('vi-VN')} {rfq.unit}
        </Fact>
        <Fact name="Nhận hàng">{DELIVERY_LABEL[rfq.deliveryMethod]}</Fact>
        {rfq.deliveryMethod === 'SHOP_DELIVERY' && rfq.recipientSnapshot && (
          <>
            <Fact name="Địa chỉ nhận hàng">
              {[
                rfq.recipientSnapshot.addressDetail,
                rfq.recipientSnapshot.wardName,
                rfq.recipientSnapshot.provinceName,
              ]
                .filter(Boolean)
                .join(', ')}
            </Fact>
            <Fact name="Điện thoại">{rfq.recipientSnapshot.phone}</Fact>
          </>
        )}
        {rfq.desiredDate && (
          <Fact name="Ngày cần hàng">{dayVN(rfq.desiredDate).split('-').reverse().join('/')}</Fact>
        )}
        {rfq.deadline && (
          <Fact name={rfq.source === 'BROADCAST_CATEGORY' ? 'Hạn nhận báo giá' : 'Hạn phản hồi'}>
            {formatDate(rfq.deadline)}
          </Fact>
        )}
      </dl>
    </section>
  );
}

export function PriceFacts({ quote }: { quote: Quote }) {
  return (
    <dl className="space-y-2">
      <Fact name="Đơn giá">{formatVnd(quote.unitPrice)}</Fact>
      <Fact name="Phí giao">{formatVnd(quote.shippingFee)}</Fact>
      <Fact name="Tổng giá trị">
        <strong>{formatVnd(quote.amount)}</strong>
      </Fact>
      <Fact name={`Đặt cọc (${quote.depositPercent}%)`}>{formatVnd(quote.depositDue)}</Fact>
      {quote.depositDeadlineDays && (
        <Fact name="Hạn đặt cọc">{quote.depositDeadlineDays} ngày từ khi chấp nhận</Fact>
      )}
      <Fact name="Thu khi giao hoặc nhận">{formatVnd(quote.amount - quote.depositDue)}</Fact>
      <Fact name="Thời gian hoàn thành">{quote.leadTime} ngày</Fact>
      <Fact name="Hiệu lực đến">{formatDate(quote.validUntil)}</Fact>
      {quote.terms && (
        <Fact name="Điều khoản">
          <span className="whitespace-pre-wrap">{quote.terms}</span>
        </Fact>
      )}
    </dl>
  );
}

function historyText(event: BuyerEvent) {
  if (event.action === 'BALANCE_COLLECTED') return 'Xưởng đã thu tiền';
  if (event.action === 'AUTO_COMPLETED') return 'Tự động hoàn tất sau 7 ngày';
  if (event.action === 'DEPOSIT_PAID') return 'Đã đặt cọc';
  if (event.action === 'DEPOSIT_EXPIRED') return 'Tự hủy do quá hạn đặt cọc';
  if (event.action === 'LATE_PAYMENT') return 'Nhận thanh toán sau khi đơn đã hủy';
  if (event.action === 'REFUNDED') return 'Đã hoàn tiền';
  if (event.action === 'REFUND_FAILED') return 'Hoàn tiền chưa thành công';
  if (event.action === 'EXTENDED') return 'Gia hạn phản hồi · Đã gửi';
  const from = event.fromState && labels[event.fromState];
  const to = labels[event.toState] ?? 'Cập nhật';
  return from && from !== to ? from + ' → ' + to : to;
}

export function History({ events }: { events: BuyerEvent[] }) {
  return (
    <section className={panel}>
      <h2 className={heading}>Lịch sử trạng thái</h2>
      <ol className="mt-5 space-y-5">
        {events.map((event) => (
          <li key={event.id} className="relative border-l-2 border-[var(--border)] pl-4">
            <span className="absolute top-1.5 -left-[5px] size-2 rounded-full bg-[var(--brand-bamboo)]" />
            <p className="font-medium">{historyText(event)}</p>
            <p className={hint}>
              {labels[event.actor]} · {formatDate(event.occurredAt)}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
