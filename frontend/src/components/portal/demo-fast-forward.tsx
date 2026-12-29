'use client';

import { FastForward } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Input } from '@/components/arc/input/input';
import { Switch } from '@/components/arc/switch/switch';
import { LoadingState } from '@/components/layout/loading-state';
import {
  DEADLINE_TEXT,
  fastForwardOrder,
  getDemoOrder,
  getDemoStatus,
  setDemoMode,
  type DemoOrder,
  type DemoStatus,
} from '@/lib/admin-demo';
import { ApiError } from '@/lib/api-client';
import { ORDER_STATE_LABEL, PAYMENT_STATE_LABEL } from '@/lib/checkout';
import { STATE_TONE } from '@/lib/orders';

const STATE_LABEL: Record<string, string> = {
  ...ORDER_STATE_LABEL,
  PENDING_PRODUCTION: 'Chờ sản xuất',
  IN_PRODUCTION: 'Đang sản xuất',
};
const REFUND_LABEL = {
  PENDING: 'Đang chờ hoàn',
  SUCCEEDED: 'Đã hoàn',
  FAILED: 'Hoàn thất bại',
};

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'medium',
});
const clock = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
});
const stateOf = (order: DemoOrder) => STATE_LABEL[order.state] ?? order.state;
const paymentOf = (order: DemoOrder) =>
  PAYMENT_STATE_LABEL[order.paymentState] ?? order.paymentState;
const message = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Không thể kết nối. Vui lòng thử lại.';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="text-[var(--text-secondary)]">{label}</dt>
      <dd className="text-right font-medium text-[var(--text-primary)]">{children}</dd>
    </div>
  );
}

/** What changed for the audience to see: state first, then money. */
function summary(before: DemoOrder, after: DemoOrder): string {
  const changes = [
    before.state !== after.state && `${stateOf(before)} → ${stateOf(after)}`,
    before.paymentState !== after.paymentState && `${paymentOf(before)} → ${paymentOf(after)}`,
    before.refundState !== after.refundState &&
      after.refundState &&
      `Khoản hoàn: ${REFUND_LABEL[after.refundState]}`,
  ].filter(Boolean);
  return changes.join(' · ');
}

export function DemoFastForward() {
  const [status, setStatus] = useState<DemoStatus | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [code, setCode] = useState('');
  const [order, setOrder] = useState<DemoOrder | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'switch' | 'find' | 'forward' | null>(null);

  useEffect(() => {
    getDemoStatus().then(setStatus, (cause: unknown) => {
      setStatus({ enabled: false, until: null });
      setError(message(cause));
    });
  }, []);

  async function toggle(enabled: boolean) {
    if (busy) return;
    setBusy('switch');
    setError('');
    try {
      setStatus(await setDemoMode(enabled));
      setOrder(null);
      setResult(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(null);
    }
  }

  async function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !code.trim()) return;
    setBusy('find');
    setError('');
    setResult(null);
    try {
      setOrder(await getDemoOrder(code));
    } catch (cause) {
      setOrder(null);
      setError(message(cause));
    } finally {
      setBusy(null);
    }
  }

  async function forward() {
    if (busy || !order) return;
    setBusy('forward');
    setError('');
    setResult(null);
    try {
      const { before, after } = await fastForwardOrder(order.code);
      setOrder(after);
      setResult(summary(before, after));
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(null);
      setConfirming(false);
    }
  }

  if (!status) return <LoadingState size="section" label="Đang tải công cụ demo..." />;

  const deadline = order?.deadline ? DEADLINE_TEXT[order.deadline.type] : null;
  return (
    <section className="max-w-2xl space-y-5">
      <header className="space-y-1">
        <h1 className="font-display text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
          Công cụ demo
        </h1>
        <p className="text-[15px] text-[var(--text-secondary)]">
          Giới thiệu vCraft cho người khác: đưa một đơn đến hạn ngay để xem hệ thống tự xử lý.
        </p>
      </header>

      <div className="flex items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-4">
        <div>
          <p className="font-medium text-[var(--text-primary)]">Chế độ demo</p>
          <p className="text-[14px] text-[var(--text-secondary)]">
            {status.until
              ? `Đang bật, tự tắt lúc ${clock.format(new Date(status.until))}.`
              : 'Đang tắt. Khi bật, chế độ này tự tắt sau 4 giờ.'}
          </p>
        </div>
        <Switch
          aria-label="Chế độ demo"
          checked={status.enabled}
          disabled={busy !== null}
          onCheckedChange={toggle}
        />
      </div>

      {status.enabled && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={find}>
          <div className="min-w-60 flex-1">
            <Input
              label="Mã đơn"
              placeholder="MH-2026-0001 hoặc DR-2026-0001"
              value={code}
              maxLength={20}
              onChange={(event) => setCode(event.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            loading={busy === 'find'}
            disabled={!code.trim() || busy !== null}
          >
            Tìm đơn
          </Button>
        </form>
      )}

      {error && <Alert tone="danger" title={error} />}
      {result !== null && (
        <Alert
          tone={result ? 'success' : 'warning'}
          title={result ? 'Đã tua đến hạn' : 'Đã chạy nhưng đơn chưa thay đổi'}
        >
          {result || 'Cổng thanh toán có thể chưa trả lời. Thử lại sau vài giây.'}
        </Alert>
      )}

      {order && (
        <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">{order.code}</h2>
            <Badge tone={STATE_TONE[order.state] ?? 'info'}>{stateOf(order)}</Badge>
          </div>
          <dl className="divide-y divide-[var(--border-subtle)] text-[15px]">
            <Row label="Loại đơn">{order.kind === 'CUSTOM' ? 'Đơn đặt riêng' : 'Đơn mua hàng'}</Row>
            <Row label="Xưởng">{order.shopName}</Row>
            <Row label="Người mua">{order.buyerName}</Row>
            <Row label="Thanh toán">{paymentOf(order)}</Row>
            {order.refundState && <Row label="Khoản hoàn">{REFUND_LABEL[order.refundState]}</Row>}
            {order.deadline && deadline && (
              <Row label={deadline.label}>{dateTime.format(new Date(order.deadline.dueAt))}</Row>
            )}
          </dl>
          {deadline ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[14px] text-[var(--text-secondary)]">{deadline.effect}</p>
              <Button disabled={busy !== null} onClick={() => setConfirming(true)}>
                <FastForward size={16} />
                Tua đến hạn
              </Button>
            </div>
          ) : (
            <p className="text-[14px] text-[var(--text-secondary)]">
              Đơn này không còn hạn nào để tua.
            </p>
          )}
        </div>
      )}

      {confirming && order && deadline && (
        <Dialog open onOpenChange={(open) => !open && !busy && setConfirming(false)}>
          <DialogContent
            title={`Tua đơn ${order.code} đến hạn?`}
            description={`${deadline.effect} Đơn của ${order.buyerName} được xử lý thật, không hoàn tác được, và người liên quan nhận thông báo.`}
          >
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" disabled={busy !== null} onClick={() => setConfirming(false)}>
                Đóng
              </Button>
              <Button loading={busy === 'forward'} disabled={busy !== null} onClick={forward}>
                Tua đến hạn
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
