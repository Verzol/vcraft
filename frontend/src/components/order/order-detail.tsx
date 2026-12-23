'use client';

import {
  ArrowLeft,
  CircleCheck,
  Clock,
  CreditCard,
  FileSearch,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  Store,
  Truck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Checkbox } from '@/components/arc/checkbox/checkbox';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { useStorefront } from '@/components/providers/storefront-provider';
import { CartThumb } from '@/components/storefront/cart-line';
import { ApiError } from '@/lib/api-client';
import { formatVnd } from '@/lib/catalog-data';
import {
  DELIVERY_LABEL,
  getOrder,
  ORDER_STATE_LABEL,
  PAYMENT_LABEL,
  PAYMENT_STATE_LABEL,
  resultHref,
  type OrderAction,
  type OrderView,
} from '@/lib/checkout';
import {
  changeOrder,
  deadlineUrgent,
  ERR_CASH_NOT_CONFIRMED,
  ERR_INVALID_REASON,
  ERR_INVALID_TRANSITION,
  ERR_ORDER_NOT_FOUND,
  ERR_NOT_CANCELLABLE,
  ERR_STATE_CHANGED,
  formatDate,
  listHref,
  LOAD_ERROR,
  REASON_MAX,
  REASON_MIN,
  STATE_TONE,
  timeLeft,
  type OrderRole,
} from '@/lib/orders';
import { OrderCancelSlot } from './order-cancel-slot';
import { OrderProgress } from './order-progress';

/** UC-33 Alt-08, Alt-10: ERR-UC33-06 while the refund retries, ERR-UC33-08 once it stopped. */
function refundNote(
  order: OrderView,
  role: OrderRole,
): { tone: 'info' | 'success' | 'danger'; text: string } | null {
  const amount = order.refund ? formatVnd(order.refund.amount) : '';
  // The workshop only follows the refund; the contact advice is for the buyer (Alt-10 step 3).
  if (role === 'seller') {
    switch (order.refund?.state) {
      case 'PENDING':
        return { tone: 'info', text: `Khoản hoàn ${amount} cho người mua đang được xử lý.` };
      case 'SUCCEEDED':
        return { tone: 'success', text: `Đã hoàn ${amount} cho người mua.` };
      case 'FAILED':
        return {
          tone: 'danger',
          text: `Hoàn ${amount} cho người mua chưa thành công. Ban quản lý làng nghề đang theo dõi khoản này.`,
        };
      default:
        return null;
    }
  }
  switch (order.refund?.state) {
    case 'PENDING':
      return {
        tone: 'info',
        text: `Khoản hoàn ${formatVnd(order.refund.amount)} đang được xử lý. Chúng tôi sẽ cập nhật khi tiền được hoàn.`,
      };
    case 'SUCCEEDED':
      return {
        tone: 'success',
        text: `Đã hoàn ${formatVnd(order.refund.amount)} về nguồn thanh toán ban đầu.`,
      };
    case 'FAILED':
      return {
        tone: 'danger',
        text: `Hoàn tiền chưa thành công, vui lòng liên hệ Ban quản lý kèm mã đơn ${order.code}.`,
      };
    default:
      return null;
  }
}

type ConfirmAction = Exclude<OrderAction, 'REJECT'>;

/** Every state change asks once before it is sent; the text says what cannot be undone. */
function confirmCopy(action: ConfirmAction, order: OrderView) {
  const pickup = order.deliveryMethod === 'PICKUP';
  switch (action) {
    case 'CONFIRM':
      return {
        title: `Xác nhận đơn ${order.code}?`,
        description:
          'Người mua được báo xưởng đang chuẩn bị hàng. Sau bước này người mua không tự hủy đơn được nữa.',
        confirm: 'Xác nhận đơn',
        icon: CircleCheck,
      };
    case 'START_DELIVERY':
      return {
        title: `Bắt đầu giao đơn ${order.code}?`,
        description: 'Người mua được báo đơn đang giao. Từ bước này đơn không hủy được nữa.',
        confirm: 'Bắt đầu giao',
        icon: Truck,
      };
    case 'MARK_DELIVERED':
      return {
        title: pickup ? `Đã bàn giao đơn ${order.code}?` : `Đã giao đơn ${order.code}?`,
        description:
          'Người mua được báo để xác nhận đã nhận hàng. Đơn tự hoàn tất sau 7 ngày nếu người mua chưa xác nhận.',
        confirm: pickup ? 'Đã bàn giao' : 'Đã giao',
        icon: PackageCheck,
      };
    case 'CONFIRM_RECEIVED':
      return {
        title: 'Bạn đã nhận đủ hàng?',
        description: 'Đơn sẽ hoàn tất và không thay đổi được nữa.',
        confirm: 'Đã nhận hàng',
        icon: PackageCheck,
      };
  }
}

/** What the current workflow step is waiting for (UC-32 Alt-05 step 2). */
function waitingNote(order: OrderView, role: OrderRole, now: number) {
  switch (order.state) {
    case 'PENDING_PAYMENT':
      return 'Chờ người mua thanh toán.';
    case 'PENDING_CONFIRM':
      // The workshop sees the deadline above its buttons; the buyer has no buttons, so it goes here.
      return role === 'buyer' && order.confirmDueAt
        ? `Chờ xưởng xác nhận · ${timeLeft(order.confirmDueAt, now).toLowerCase()}`
        : 'Chờ xưởng xác nhận.';
    case 'PREPARING':
      return role === 'seller'
        ? 'Chuẩn bị xong thì bấm bước tiếp theo.'
        : 'Xưởng đang chuẩn bị hàng.';
    case 'SHIPPING':
      return 'Đơn đang trên đường giao.';
    case 'DELIVERED':
      return order.autoCompleteAt
        ? `Chờ người mua xác nhận · tự hoàn tất lúc ${formatDate(order.autoCompleteAt)}`
        : 'Chờ người mua xác nhận đã nhận hàng.';
    default:
      return '';
  }
}

/**
 * UC-32 step 3-8, Alt-01, Alt-02, Alt-05 and UC-33 cancels: one ready order for its workshop or its
 * buyer. Buttons come from `allowedActions` and `canCancel`; the backend checks again on every call.
 */
export function OrderDetail({ id, role }: { id: string; role: OrderRole }) {
  const { toast } = useToastStack();
  const router = useRouter();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<ConfirmAction | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setOrder(await getOrder(id));
      setError('');
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === ERR_ORDER_NOT_FOUND ? err.message : LOAD_ERROR,
      );
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    getOrder(id)
      .then((o) => active && setOrder(o))
      .catch((err: unknown) => {
        if (active)
          setError(
            err instanceof ApiError && err.code === ERR_ORDER_NOT_FOUND ? err.message : LOAD_ERROR,
          );
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(tick);
  }, []);

  /**
   * Sends one action. Returns 'ok', 'closed' (the dialog should close: the order moved or the call
   * failed for another reason) or the field error to show inside the dialog.
   */
  const run = async (
    action: OrderAction,
    extra: { reason?: string; cashCollected?: boolean } = {},
  ): Promise<{ ok: true } | { ok: false; fieldError?: string }> => {
    if (!order) return { ok: false };
    setBanner('');
    setBusy(true);
    try {
      const next = await changeOrder(order.id, { action, fromState: order.state, ...extra });
      setOrder(next);
      toast({ type: 'success', title: `Đơn ${next.code}: ${ORDER_STATE_LABEL[next.state]}` });
      return { ok: true };
    } catch (err) {
      if (
        err instanceof ApiError &&
        [ERR_CASH_NOT_CONFIRMED, ERR_INVALID_REASON].includes(err.code)
      ) {
        return { ok: false, fieldError: err.message };
      }
      if (!(err instanceof ApiError)) {
        setBanner('Hệ thống đang gặp sự cố. Vui lòng thử lại sau.');
      } else if (err.code === ERR_STATE_CHANGED) {
        // Alt-07: show what the order is now.
        setBanner(err.message);
        await load();
      } else if (err.code === ERR_INVALID_TRANSITION) {
        toast({ type: 'error', title: err.message });
        await load();
      } else {
        setBanner(err.message);
      }
      return { ok: false };
    } finally {
      setBusy(false);
    }
  };

  /** Alt-13, Alt-14: the order moved on; show why and what it is now. */
  const cancelFailed = async (err: unknown) => {
    if (!(err instanceof ApiError)) {
      setBanner('Hệ thống đang gặp sự cố. Vui lòng thử lại sau.');
      return;
    }
    if (err.code === ERR_NOT_CANCELLABLE) toast({ type: 'error', title: err.message });
    else setBanner(err.message);
    await load();
  };

  if (error) {
    return (
      <div className="space-y-4">
        <BackLink role={role} />
        {error === LOAD_ERROR ? (
          <Alert tone="danger" title={error}>
            <Button variant="secondary" size="sm" className="mt-2" onClick={() => void load()}>
              <RefreshCw size={14} strokeWidth={1.75} />
              Thử lại
            </Button>
          </Alert>
        ) : (
          // Alt-11: a full empty state with a way back, not a bare strip on a blank page.
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
            <EmptyState
              icon={<FileSearch size={20} strokeWidth={1.5} />}
              title="Không xem được đơn hàng"
              description={error}
              action={
                <Button onClick={() => router.push(listHref(role))}>
                  {role === 'seller' ? 'Về Đơn bán hàng' : 'Về Đơn mua của tôi'}
                </Button>
              }
            />
          </div>
        )}
      </div>
    );
  }
  if (!order) return <LoadingState size="section" label="Đang tải đơn hàng..." />;

  const pickup = order.deliveryMethod === 'PICKUP';
  const can = (a: OrderAction) => order.allowedActions.includes(a);
  const refund = refundNote(order, role);
  const address = order.recipient.addressDetail
    ? [order.recipient.addressDetail, order.recipient.wardName, order.recipient.provinceName]
        .filter(Boolean)
        .join(', ')
    : null;
  const primary: ConfirmAction | null = can('CONFIRM')
    ? 'CONFIRM'
    : can('START_DELIVERY')
      ? 'START_DELIVERY'
      : can('MARK_DELIVERED')
        ? 'MARK_DELIVERED'
        : can('CONFIRM_RECEIVED')
          ? 'CONFIRM_RECEIVED'
          : null;
  const PrimaryIcon = primary ? confirmCopy(primary, order).icon : null;
  const ended = order.state === 'CANCELLED' || order.state === 'REJECTED';

  return (
    <div className="space-y-5">
      <BackLink role={role} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="font-display text-[26px] font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
          {order.code}
        </h1>
        <Badge tone={STATE_TONE[order.state] ?? 'neutral'} dot>
          {ORDER_STATE_LABEL[order.state]}
        </Badge>
        <span className="text-[14px] text-[var(--text-muted)]">
          Đặt lúc {formatDate(order.createdAt)}
        </span>
      </div>

      {banner && <Alert tone="warning" title={banner} />}
      {refund && <Alert tone={refund.tone} title={refund.text} />}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <Section title={role === 'buyer' ? order.shop.name : `Sản phẩm (${order.lines.length})`}>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {order.lines.map((line, i) => (
                <li key={`${line.productId}-${i}`} className="flex items-center gap-3 py-2.5">
                  <CartThumb src={line.image} className="h-12 w-12" />
                  <div className="min-w-0 flex-1">
                    {line.slug ? (
                      <Link
                        href={`/products/${line.slug}`}
                        className="line-clamp-2 cursor-pointer text-[14.5px] font-medium hover:underline"
                      >
                        {line.name}
                      </Link>
                    ) : (
                      <p className="line-clamp-2 text-[14.5px] font-medium">{line.name}</p>
                    )}
                    <p className="price-tabular text-[13px] text-[var(--text-secondary)]">
                      {formatVnd(line.unitPrice)} × {line.quantity}
                      {line.damagedQty > 0 && (
                        <span className="text-[var(--status-danger-fg)]">
                          {' '}
                          · Hư hỏng {line.damagedQty}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="price-tabular text-[14.5px] font-medium">
                    {formatVnd(line.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-[14.5px]">
              <Row label="Tiền hàng" value={formatVnd(order.subtotal)} />
              <Row label="Phí giao" value={formatVnd(order.shippingFee)} />
              <Row label="Tổng thanh toán" value={formatVnd(order.amount)} strong />
            </dl>
          </Section>

          <Section title="Giao hàng và thanh toán">
            <dl className="grid gap-x-6 gap-y-2.5 text-[14.5px] sm:grid-cols-[150px_1fr]">
              <Info
                label="Người nhận"
                value={`${order.recipient.fullName} · ${order.recipient.phone}`}
              />
              <Info label="Phương thức giao" value={DELIVERY_LABEL[order.deliveryMethod]} />
              <Info
                label={pickup ? 'Nhận tại' : 'Địa chỉ nhận'}
                value={pickup ? `Xưởng: ${order.shop.address}` : (address ?? '')}
              />
              <Info
                label="Thanh toán"
                value={`${order.paymentMethod ? PAYMENT_LABEL[order.paymentMethod] : ''} · ${PAYMENT_STATE_LABEL[order.paymentState]}`}
              />
              {order.note && <Info label="Ghi chú" value={order.note} />}
            </dl>
            {role === 'seller' && (
              <p className="mt-3 flex items-start gap-2 text-[12.5px] text-[var(--text-muted)]">
                <Store size={14} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden />
                Thông tin người nhận chỉ dùng để giao đơn này.
              </p>
            )}
          </Section>
        </div>

        {/* On a phone the progress and the next action come first (Fitts). */}
        <aside className="order-first rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] lg:sticky lg:top-24 lg:order-none">
          <div className="p-5">
            <h2 className="mb-4 text-[15.5px] font-semibold">Tiến trình đơn hàng</h2>
            <OrderProgress order={order} currentNote={waitingNote(order, role, now)} />
          </div>

          {(primary ||
            can('REJECT') ||
            order.canCancel ||
            (role === 'buyer' && (order.state === 'PENDING_PAYMENT' || ended))) && (
            <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] p-5">
              {order.confirmDueAt && (
                <p
                  className={`mb-1 inline-flex items-center gap-1.5 text-[13.5px] ${deadlineUrgent(order.confirmDueAt, now) ? 'font-medium text-[var(--status-danger-fg)]' : 'text-[var(--status-warning-fg)]'}`}
                >
                  <Clock size={15} strokeWidth={1.75} aria-hidden />
                  Hạn xác nhận: {timeLeft(order.confirmDueAt, now)}
                </p>
              )}
              {primary && PrimaryIcon && (
                <Button disabled={busy} onClick={() => setPending(primary)}>
                  <PrimaryIcon size={16} strokeWidth={1.75} />
                  {confirmCopy(primary, order).confirm}
                </Button>
              )}
              {can('REJECT') && (
                <Button variant="ghost" disabled={busy} onClick={() => setRejecting(true)}>
                  <X size={16} strokeWidth={1.75} />
                  Từ chối đơn
                </Button>
              )}
              {role === 'buyer' && order.state === 'PENDING_PAYMENT' && (
                <Button onClick={() => router.push(resultHref(order.id))}>
                  <CreditCard size={16} strokeWidth={1.75} />
                  Thanh toán lại
                </Button>
              )}
              {role === 'buyer' && ended && <Rebuy order={order} />}
              <OrderCancelSlot
                orderId={order.id}
                kind="READY"
                viewer={role === 'seller' ? 'SELLER' : 'BUYER'}
                order={order}
                disabled={busy}
                onCancelled={(next) => {
                  setBanner('');
                  setOrder(next);
                  toast({ type: 'success', title: `Đã hủy đơn ${next.code}` });
                }}
                onError={(err) => void cancelFailed(err)}
              />
            </div>
          )}
        </aside>
      </div>

      <ConfirmDialog
        order={order}
        action={pending}
        busy={busy}
        onClose={() => setPending(null)}
        onConfirm={async (extra) => {
          if (!pending) return undefined;
          const result = await run(pending, extra);
          if (result.ok || !result.fieldError) setPending(null);
          return result.ok ? undefined : result.fieldError;
        }}
      />
      <RejectDialog
        open={rejecting}
        code={order.code}
        busy={busy}
        onClose={() => setRejecting(false)}
        onSubmit={async (reason) => {
          const result = await run('REJECT', { reason });
          if (result.ok || !result.fieldError) setRejecting(false);
          return result.ok ? undefined : result.fieldError;
        }}
      />
    </div>
  );
}

/** Confirm, start delivery, delivered (with the COD cash check, Alt-10) and received. */
function ConfirmDialog({
  order,
  action,
  busy,
  onClose,
  onConfirm,
}: {
  order: OrderView;
  action: ConfirmAction | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (extra: { cashCollected?: boolean }) => Promise<string | undefined>;
}) {
  const [cash, setCash] = useState(false);
  const [error, setError] = useState('');
  const cashBox = useRef<HTMLButtonElement>(null);
  const copy = action ? confirmCopy(action, order) : null;
  const needsCash = action === 'MARK_DELIVERED' && order.paymentMethod === 'COD';
  const close = () => {
    if (busy) return;
    setCash(false);
    setError('');
    onClose();
  };
  const submit = async () => {
    if (needsCash && !cash) {
      setError(
        `Vui lòng xác nhận đã thu đủ ${formatVnd(order.amount)} trước khi đánh dấu đã giao.`,
      );
      cashBox.current?.focus();
      return;
    }
    const fieldError = await onConfirm(needsCash ? { cashCollected: true } : {});
    if (fieldError) {
      setError(fieldError);
      cashBox.current?.focus();
    } else {
      setCash(false);
      setError('');
    }
  };
  return (
    <Dialog open={action !== null} onOpenChange={(next) => !next && close()}>
      {copy && (
        <DialogContent title={copy.title} description={copy.description}>
          <div className="flex flex-col gap-4 pt-1">
            {needsCash && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-2">
                <Checkbox
                  ref={cashBox}
                  label={`Đã thu đủ ${formatVnd(order.amount)} tiền mặt`}
                  aria-invalid={error ? true : undefined}
                  aria-errormessage={error ? 'cash-error' : undefined}
                  className={
                    error ? '[&_span:first-child]:!border-[var(--status-danger-fg)]' : undefined
                  }
                  checked={cash}
                  onCheckedChange={(v) => {
                    setCash(v === true);
                    setError('');
                  }}
                />
                {error && (
                  <p
                    id="cash-error"
                    role="alert"
                    className="mt-1 text-[13px] text-[var(--status-danger-fg)]"
                  >
                    {error}
                  </p>
                )}
              </div>
            )}
            {!needsCash && error && <Alert tone="danger" title={error} />}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" disabled={busy} onClick={close}>
                Đóng
              </Button>
              <Button loading={busy} onClick={() => void submit()}>
                <copy.icon size={16} strokeWidth={1.75} />
                {copy.confirm}
              </Button>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

function Rebuy({ order }: { order: OrderView }) {
  const router = useRouter();
  const { addToCart } = useStorefront();
  const { toast } = useToastStack();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      loading={busy}
      onClick={async () => {
        setBusy(true);
        // Alt-05: what can still be bought goes back into the cart; say what could not.
        let added = 0;
        for (const line of order.lines) {
          if (
            line.productId &&
            (await addToCart(line.productId, { quantity: line.quantity, silent: true }))
          ) {
            added += 1;
          }
        }
        setBusy(false);
        const missed = order.lines.length - added;
        if (added === 0) {
          toast({ type: 'error', title: 'Các món trong đơn này hiện không còn mua được.' });
          return;
        }
        toast({
          type: missed ? 'warning' : 'success',
          title: missed
            ? `Đã thêm ${added} món vào giỏ. ${missed} món không còn mua được.`
            : `Đã thêm ${added} món vào giỏ.`,
        });
        router.push('/cart');
      }}
    >
      <ShoppingBag size={16} strokeWidth={1.75} />
      Mua lại
    </Button>
  );
}

function RejectDialog({
  open,
  code,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  code: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<string | undefined>;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const close = () => {
    if (busy) return;
    setReason('');
    setError('');
    onClose();
  };
  const submit = async () => {
    const trimmed = reason.trim();
    // Alt-08: nothing is sent while the reason is out of range.
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) {
      setError('Vui lòng nhập lý do từ 10 đến 500 ký tự.');
      return;
    }
    const fieldError = await onSubmit(trimmed);
    if (fieldError) {
      setError(fieldError);
    } else {
      setReason('');
      setError('');
    }
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        title={`Từ chối đơn ${code}?`}
        description="Người mua sẽ thấy lý do. Hàng được trả về số còn bán; đơn đã thanh toán online được hoàn tiền."
      >
        <div className="flex flex-col gap-4 pt-1">
          <Textarea
            label="Lý do từ chối"
            value={reason}
            rows={3}
            maxLength={REASON_MAX}
            placeholder="Ví dụ: Hết nguyên liệu mây, không giao được tới địa chỉ này"
            description={`Từ ${REASON_MIN} đến ${REASON_MAX} ký tự · ${reason.trim().length}/${REASON_MAX}`}
            error={error || undefined}
            onChange={(e) => (setReason(e.target.value), setError(''))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={close}>
              Đóng
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void submit()}>
              Từ chối đơn
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BackLink({ role }: { role: OrderRole }) {
  return (
    <Link
      href={listHref(role)}
      className="-my-2 inline-flex min-h-10 cursor-pointer items-center gap-1.5 py-2 text-[14px] font-medium text-[var(--brand-bamboo)] hover:underline"
    >
      <ArrowLeft size={15} strokeWidth={1.75} />
      {role === 'seller' ? 'Đơn bán hàng' : 'Đơn mua của tôi'}
    </Link>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="p-5">
      <h2 className="mb-3 text-[15.5px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="contents">
      <dt className="text-[var(--text-muted)]">{label}</dt>
      <dd className="whitespace-pre-line text-[var(--text-primary)]">{value}</dd>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={strong ? 'font-semibold' : 'text-[var(--text-secondary)]'}>{label}</dt>
      <dd className={`price-tabular ${strong ? 'text-[18px] font-bold' : ''}`}>{value}</dd>
    </div>
  );
}
