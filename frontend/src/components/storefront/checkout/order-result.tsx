'use client';

import { CircleCheck, Clock, RefreshCw, ShoppingBag, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth } from '@/components/providers/auth-provider';
import { useStorefront } from '@/components/providers/storefront-provider';
import { ApiError } from '@/lib/api-client';
import { loginHref } from '@/lib/auth-redirect';
import { formatVnd } from '@/lib/catalog-data';
import {
  checkPaymentStatus,
  DELIVERY_LABEL,
  getOrder,
  ORDER_STATE_LABEL,
  PAYMENT_LABEL,
  PAYMENT_STATE_LABEL,
  paymentFailedMessage,
  paymentPendingMessage,
  resultHref,
  retryPayment,
  type OrderView,
} from '@/lib/checkout';
import { OrderCancelSlot } from '@/components/order/order-cancel-slot';
import { CartThumb } from '../cart-line';
import { PAY_ERROR_KEY } from './checkout-page';

function takeSession(key: string) {
  try {
    const value = sessionStorage.getItem(key);
    if (value) sessionStorage.removeItem(key);
    return value;
  } catch {
    return null;
  }
}

/** UC-31 step 7, Alt-02 step 5, Alt-03, Alt-04, Alt-09, Alt-14: what happened to the order just placed. */
export function OrderResult({ orderId }: { orderId: string }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { addToCart } = useStorefront();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gatewayError, setGatewayError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'retry' | 'check' | 'rebuy' | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const started = useRef(false);

  const load = useCallback(
    (check: boolean) =>
      (check ? checkPaymentStatus(orderId) : getOrder(orderId))
        .then((o) => {
          setOrder(o);
          setError(null);
          return o;
        })
        .catch((err: unknown) => {
          setError(err instanceof ApiError ? err.message : 'Không tải được đơn hàng.');
          return null;
        }),
    [orderId],
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(loginHref(resultHref(orderId)));
      return;
    }
    if (started.current) return;
    started.current = true;
    const payError = takeSession(PAY_ERROR_KEY(orderId));
    // Coming back from the gateway: ask it for the result first (Alt-02 step 5, Alt-14).
    void load(true).then(() => {
      if (payError) setGatewayError(payError);
    });
  }, [authLoading, user, orderId, load, router]);

  useEffect(() => {
    // Back from the gateway may restore this page from the browser cache; ask again.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setBusy(null);
        void load(true);
      }
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [load]);

  const waiting = order?.state === 'PENDING_PAYMENT';
  useEffect(() => {
    if (!waiting) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [waiting]);

  const msLeft = order?.paymentDueAt
    ? Math.max(0, new Date(order.paymentDueAt).getTime() - now)
    : 0;
  const minutes = Math.ceil(msLeft / 60000);
  const expiredOnScreen = waiting && msLeft === 0;
  useEffect(() => {
    // Deadline passed while watching: the server cancels it within a minute.
    if (!expiredOnScreen) return;
    const timer = window.setTimeout(() => void load(true), 5000);
    return () => window.clearTimeout(timer);
  }, [expiredOnScreen, load]);

  const retry = async () => {
    setGatewayError(null);
    setBusy('retry');
    try {
      const res = await retryPayment(orderId);
      if (res.payUrl) {
        // Same tab as the first attempt (Alt-02); the gateway sends the buyer back here.
        window.location.assign(res.payUrl);
        return;
      }
      setOrder(res.order);
    } catch (err) {
      setGatewayError(
        err instanceof ApiError ? err.message : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
      );
      void load(false);
    }
    setBusy(null);
  };

  const check = async () => {
    setBusy('check');
    await load(true);
    setBusy(null);
  };

  const rebuy = async () => {
    if (!order) return;
    setBusy('rebuy');
    // "Mua lại" puts what can still be bought back into the cart (Alt-04 step 2).
    for (const line of order.lines) {
      if (line.productId)
        await addToCart(line.productId, {
          quantity: line.quantity,
          silent: true,
        });
    }
    setBusy(null);
    router.push('/cart');
  };

  if (error && !order) {
    return (
      <Shell>
        <Alert tone="danger" title={error} />
      </Shell>
    );
  }
  if (!order) {
    return (
      <Shell>
        <LoadingState size="section" label="Đang tải đơn hàng..." />
      </Shell>
    );
  }

  const placed = order.state !== 'PENDING_PAYMENT' && order.state !== 'CANCELLED';
  const attempt = order.payment?.status;
  const failed = waiting && attempt === 'FAILED';
  const pendingResult =
    waiting && !failed && !gatewayError && (attempt === 'PENDING' || attempt === 'INITIATED');

  return (
    <Shell>
      <div className="mx-auto max-w-[720px] space-y-5">
        <div className="rounded-[var(--radius-lg)] bg-[var(--bg-surface)] px-6 py-8 text-center ring-1 ring-[var(--border-subtle)]">
          {placed ? (
            <>
              <CircleCheck
                className="mx-auto h-12 w-12 text-[var(--brand-bamboo)]"
                strokeWidth={1.5}
              />
              <h2 className="mt-3 font-display text-[24px] font-bold">Đặt hàng thành công</h2>
              <p className="mt-1.5 text-[15px] text-[var(--text-secondary)]">
                Mã đơn <strong className="text-[var(--text-primary)]">{order.code}</strong>. Xưởng
                sẽ xác nhận đơn trong 3 ngày.
              </p>
            </>
          ) : waiting ? (
            <>
              <Clock
                className="mx-auto h-12 w-12 text-[var(--status-warning-fg)]"
                strokeWidth={1.5}
              />
              <h2 className="mt-3 font-display text-[22px] font-bold">
                Đơn hàng đã được tạo. Vui lòng hoàn tất thanh toán trong 15 phút
              </h2>
              <p className="mt-1.5 text-[15px] text-[var(--text-secondary)]">
                Mã đơn <strong className="text-[var(--text-primary)]">{order.code}</strong> · Còn
                lại{' '}
                <strong className="price-tabular text-[var(--text-primary)]" aria-live="polite">
                  {String(Math.floor(msLeft / 60000)).padStart(2, '0')}:
                  {String(Math.floor((msLeft % 60000) / 1000)).padStart(2, '0')}
                </strong>
              </p>
            </>
          ) : (
            <>
              <XCircle
                className="mx-auto h-12 w-12 text-[var(--status-danger-fg)]"
                strokeWidth={1.5}
              />
              <h2 className="mt-3 font-display text-[22px] font-bold">
                Đơn hàng {order.code} đã bị hủy
              </h2>
              {order.cancelReason && (
                <p className="mt-1.5 text-[15px] text-[var(--text-secondary)]">
                  Lý do: {order.cancelReason}
                </p>
              )}
            </>
          )}
        </div>

        {gatewayError && <Alert tone="danger" title={gatewayError} />}
        {failed && !gatewayError && <Alert tone="danger" title={paymentFailedMessage(minutes)} />}
        {pendingResult && <Alert tone="warning" title={paymentPendingMessage(minutes)} />}

        {waiting && (
          <div className="flex flex-wrap justify-center gap-2.5">
            <Button
              loading={busy === 'retry'}
              disabled={busy !== null || expiredOnScreen}
              onClick={() => void retry()}
            >
              {attempt ? 'Thanh toán lại' : 'Thanh toán'}
            </Button>
            <Button
              variant="secondary"
              loading={busy === 'check'}
              disabled={busy !== null}
              onClick={() => void check()}
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
              Kiểm tra lại kết quả
            </Button>
            {/* UC-31 Alt-03: the buyer may also give up here (UC-33 Alt-02). */}
            <OrderCancelSlot
              orderId={order.id}
              kind="READY"
              viewer="BUYER"
              order={order}
              disabled={busy !== null}
              onCancelled={setOrder}
              onError={(err) => {
                setGatewayError(
                  err instanceof ApiError
                    ? err.message
                    : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
                );
                void load(false);
              }}
            />
          </div>
        )}

        <section className="rounded-[var(--radius-md)] bg-[var(--bg-surface)] p-5 ring-1 ring-[var(--border-subtle)]">
          <dl className="grid gap-x-6 gap-y-2.5 text-[14.5px] sm:grid-cols-2">
            <Info label="Trạng thái đơn" value={ORDER_STATE_LABEL[order.state] ?? order.state} />
            <Info
              label="Thanh toán"
              value={`${order.paymentMethod ? PAYMENT_LABEL[order.paymentMethod] : ''} · ${PAYMENT_STATE_LABEL[order.paymentState]}`}
            />
            <Info label="Phương thức giao" value={DELIVERY_LABEL[order.deliveryMethod]} />
            <Info label="Xưởng" value={order.shop.name} />
          </dl>
          <ul className="mt-4 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {order.lines.map((line, i) => (
              <li key={`${line.productId}-${i}`} className="flex items-center gap-3 py-3">
                <CartThumb src={line.image} className="h-12 w-12" />
                <p className="min-w-0 flex-1 truncate text-[14.5px]">
                  {line.name} <span className="text-[var(--text-muted)]">× {line.quantity}</span>
                </p>
                <span className="price-tabular text-[14.5px] font-medium">
                  {formatVnd(line.lineTotal)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-[14.5px]">
            <Info label="Tiền hàng" value={formatVnd(order.subtotal)} inline />
            <Info label="Phí giao" value={formatVnd(order.shippingFee)} inline />
            <Info label="Tổng thanh toán" value={formatVnd(order.amount)} inline strong />
          </dl>
        </section>

        <div className="flex flex-wrap justify-center gap-2.5">
          {order.state === 'CANCELLED' && (
            <Button
              loading={busy === 'rebuy'}
              disabled={busy !== null}
              onClick={() => void rebuy()}
            >
              <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
              Mua lại
            </Button>
          )}
          <Link
            href="/products"
            className="inline-flex h-10 cursor-pointer items-center rounded-full px-5 text-[14.5px] font-medium text-[var(--brand-bamboo)] hover:bg-[var(--bg-subtle)]"
          >
            Tiếp tục mua sắm
          </Link>
        </div>
      </div>
    </Shell>
  );
}

function Info({
  label,
  value,
  inline,
  strong,
}: {
  label: string;
  value: string;
  inline?: boolean;
  strong?: boolean;
}) {
  return (
    <div className={inline ? 'flex items-baseline justify-between gap-3' : ''}>
      <dt className="text-[var(--text-muted)]">{label}</dt>
      <dd
        className={`${inline ? 'price-tabular' : 'font-medium'} ${strong ? 'text-[18px] font-bold' : ''}`}
      >
        {value}
      </dd>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[var(--page-max)] px-4 pb-10 pt-8 sm:px-6">{children}</div>;
}
