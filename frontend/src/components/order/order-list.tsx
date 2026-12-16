'use client';

import { ChevronRight, Clock, MessageSquareText, Package, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import ChipGroup from '@/components/arc/chip-group/chip-group';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { SearchField } from '@/components/arc/search-field/search-field';
import { Select } from '@/components/arc/select/select';
import { LoadingState } from '@/components/layout/loading-state';
import { ApiError } from '@/lib/api-client';
import { formatVnd } from '@/lib/catalog-data';
import { DELIVERY_LABEL, ORDER_STATE_LABEL, PAYMENT_STATE_LABEL } from '@/lib/checkout';
import {
  ago,
  deadlineUrgent,
  formatDate,
  listOrders,
  LOAD_ERROR,
  ORDER_FILTERS,
  orderHref,
  PAYMENT_SHORT,
  timeLeft,
  type OrderPage,
  type OrderRole,
  type OrderSummary,
} from '@/lib/orders';
import { CartThumb } from '@/components/storefront/cart-line';
import { MiniTracker } from './order-progress';

const SEARCH_DELAY_MS = 300;
const SEARCH_MAX = 50;
/** Select needs a non-empty value for "all states". */
const ALL = 'ALL';

/**
 * UC-32 step 1-2 (workshop) and Alt-05 (buyer): newest first, filter by state and search by code
 * without reloading the page, 20 at a time (BR-14). Alt-12 empty states, Alt-13 retry.
 */
export function OrderList({
  role,
  title,
  description,
  titleClass,
}: {
  role: OrderRole;
  title: string;
  description?: string;
  /** Each area keeps its own page title style. */
  titleClass: string;
}) {
  const router = useRouter();
  const [state, setState] = useState('');
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState<OrderPage | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [more, setMore] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const key = `${state}|${q}|${attempt}`;
  const loading = loadedKey !== key;

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(query.trim()), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    let active = true;
    listOrders(role, { state: state || undefined, q: q || undefined })
      .then((page) => {
        if (!active) return;
        setData(page);
        setError('');
      })
      .catch((err: unknown) => {
        if (active)
          setError(err instanceof ApiError && err.status < 500 ? err.message : LOAD_ERROR);
      })
      .finally(() => active && setLoadedKey(key));
    return () => {
      active = false;
    };
  }, [role, state, q, key]);

  const load = () => setAttempt((n) => n + 1);

  const loadMore = async () => {
    if (!data?.nextCursor) return;
    setMore(true);
    try {
      const page = await listOrders(role, {
        state: state || undefined,
        q: q || undefined,
        cursor: data.nextCursor,
      });
      setData({
        items: [...data.items, ...page.items],
        nextCursor: page.nextCursor,
      });
    } catch {
      setError(LOAD_ERROR);
    } finally {
      setMore(false);
    }
  };

  const filtered = state !== '' || q !== '';
  const placeholder =
    role === 'seller' ? 'Mã đơn, sản phẩm, người nhận' : 'Mã đơn, sản phẩm, xưởng';
  const clear = () => {
    setState('');
    setQuery('');
    setQ('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className={titleClass}>{title}</h1>
          {description && (
            <p className="mt-1 text-[14px] text-[var(--text-secondary)]">{description}</p>
          )}
        </div>
        {/* Search sits beside the title on desktop, so the nine chips keep one full row. */}
        <div className="hidden w-[340px] shrink-0 lg:block [&_label]:sr-only">
          <SearchField
            label="Tìm đơn"
            placeholder={placeholder}
            value={query}
            maxLength={SEARCH_MAX}
            onValueChange={setQuery}
          />
        </div>
      </div>

      {/* Phone and tablet: a dropdown instead of nine chips that would stack (Hick). */}
      <div className="hidden lg:block">
        <ChipGroup
          label="Lọc theo trạng thái"
          options={[
            { value: '', label: 'Tất cả' },
            ...ORDER_FILTERS.map((s) => ({ value: s, label: ORDER_STATE_LABEL[s] })),
          ]}
          value={[state]}
          onValueChange={(v) => setState(v[0] ?? '')}
          multiple={false}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
        <Select
          label="Trạng thái"
          value={state || ALL}
          onValueChange={(v) => setState(v === ALL ? '' : v)}
          options={[
            { value: ALL, label: 'Tất cả' },
            ...ORDER_FILTERS.map((s) => ({ value: s, label: ORDER_STATE_LABEL[s] })),
          ]}
        />
        <SearchField
          label="Tìm đơn"
          placeholder={placeholder}
          value={query}
          maxLength={SEARCH_MAX}
          onValueChange={setQuery}
        />
      </div>

      {error && !data ? (
        <Alert tone="danger" title={error}>
          <Button variant="secondary" size="sm" className="mt-2" onClick={load}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Thử lại
          </Button>
        </Alert>
      ) : !data ? (
        <Surface>
          <LoadingState size="inline" label="Đang tải đơn hàng..." className="py-14" />
        </Surface>
      ) : data.items.length === 0 ? (
        <Surface>
          <EmptyState
            icon={<Package size={20} strokeWidth={1.5} />}
            title={filtered ? 'Không có đơn phù hợp bộ lọc' : 'Chưa có đơn hàng nào'}
            description={
              filtered
                ? 'Thử chọn trạng thái khác hoặc xóa từ khóa tìm kiếm.'
                : role === 'buyer'
                  ? 'Đơn hàng bạn đặt sẽ hiển thị tại đây.'
                  : 'Đơn hàng khách đặt ở xưởng sẽ hiển thị tại đây.'
            }
            action={
              filtered ? (
                <Button variant="secondary" onClick={clear}>
                  Xóa bộ lọc
                </Button>
              ) : role === 'buyer' ? (
                <Button onClick={() => router.push('/products')}>Xem sản phẩm</Button>
              ) : undefined
            }
          />
        </Surface>
      ) : (
        <Surface>
          {error && (
            <div className="border-b border-[var(--border-subtle)] p-3">
              <Alert tone="danger" title={error} />
            </div>
          )}
          <div
            aria-hidden
            className={`hidden border-b border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)] lg:grid ${COLS}`}
          >
            <span>Sản phẩm</span>
            <span>{role === 'seller' ? 'Người nhận · Giao hàng' : 'Xưởng · Giao hàng'}</span>
            <span>Thanh toán</span>
            <span>Tiến trình</span>
            <span className="text-right">Tổng tiền</span>
            <span />
          </div>
          <ul
            aria-busy={loading || undefined}
            className={`divide-y divide-[var(--border-subtle)] transition-opacity ${loading ? 'opacity-55' : ''}`}
          >
            {data.items.map((o) => (
              <Row key={o.id} order={o} role={role} now={now} q={q} />
            ))}
          </ul>
          {data.nextCursor && (
            <div className="border-t border-[var(--border-subtle)] p-3 text-center">
              <Button variant="secondary" loading={more} onClick={() => void loadMore()}>
                Tải thêm đơn
              </Button>
            </div>
          )}
        </Surface>
      )}
    </div>
  );
}

/** Desktop columns, shared by the header and every row so they line up. */
const COLS =
  'gap-x-5 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.5fr)_130px_16px]';

function Row({
  order,
  role,
  now,
  q,
}: {
  order: OrderSummary;
  role: OrderRole;
  now: number;
  /** Current search, highlighted where it matches. */
  q: string;
}) {
  const deadline = role === 'seller' && order.confirmDueAt ? order.confirmDueAt : null;
  const who = role === 'seller' ? order.recipientName : order.shop.name;
  const delivery = [DELIVERY_LABEL[order.deliveryMethod] ?? order.deliveryMethod, order.area]
    .filter(Boolean)
    .join(' · ');
  return (
    <li>
      <Link
        href={orderHref(role, order.id)}
        className={`grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2.5 px-4 py-3 transition-colors hover:bg-[var(--bg-subtle)]/50 lg:px-5 ${COLS}`}
      >
        {/* Product: first item, code and date. */}
        <div className="flex min-w-0 items-center gap-3">
          <CartThumb src={order.firstItem?.image ?? null} className="h-11 w-11 shrink-0" />
          <div className="min-w-0">
            <p
              title={order.firstItem?.name}
              className="line-clamp-2 text-[14.5px] font-medium text-[var(--text-primary)] lg:line-clamp-1"
            >
              <Highlight text={order.firstItem?.name ?? order.code} q={q} />
              {order.otherItemCount > 0 && (
                <span className="font-normal text-[var(--text-muted)]">
                  {' '}
                  +{order.otherItemCount}
                </span>
              )}
            </p>
            <p className="text-[13px] tabular-nums text-[var(--text-muted)] lg:truncate">
              <Highlight text={order.code} q={q} /> · {formatDate(order.createdAt)}
            </p>
          </div>
        </div>

        {/* Amount: top right on a phone, fifth column on desktop. */}
        <div className="col-start-2 row-start-1 text-right lg:col-start-5">
          <p className="price-tabular text-[15px] font-semibold">{formatVnd(order.amount)}</p>
          {deadline && (
            <p
              className={`mt-0.5 inline-flex items-center gap-1 whitespace-nowrap text-[12.5px] ${deadlineUrgent(deadline, now) ? 'font-medium text-[var(--status-danger-fg)]' : 'text-[var(--status-warning-fg)]'}`}
            >
              <Clock size={13} strokeWidth={1.75} aria-hidden />
              {timeLeft(deadline, now)}
            </p>
          )}
        </div>

        {/* Who and how it ships. */}
        <div className="col-span-2 min-w-0 text-[13.5px] lg:col-span-1 lg:col-start-2 lg:row-start-1">
          <p className="flex items-center gap-1.5 truncate text-[var(--text-primary)]">
            <span className="truncate" title={who}>
              <Highlight text={who ?? ''} q={q} />
            </span>
            {order.hasNote && (
              <span title="Người mua có ghi chú" className="shrink-0 text-[var(--brand-rattan)]">
                <MessageSquareText size={14} strokeWidth={1.75} aria-hidden />
                <span className="sr-only">Có ghi chú của người mua</span>
              </span>
            )}
          </p>
          <p className="truncate text-[13px] text-[var(--text-muted)]" title={delivery}>
            {delivery}
          </p>
        </div>

        {/* Payment method and state. */}
        <div className="hidden min-w-0 text-[13.5px] lg:col-start-3 lg:row-start-1 lg:block">
          <p className="text-[var(--text-primary)]">
            {order.paymentMethod ? (PAYMENT_SHORT[order.paymentMethod] ?? order.paymentMethod) : ''}
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            {PAYMENT_STATE_LABEL[order.paymentState] ?? order.paymentState}
          </p>
        </div>

        {/* Progress. */}
        <div className="col-span-2 lg:col-span-1 lg:col-start-4 lg:row-start-1">
          <MiniTracker
            state={order.state}
            deliveryMethod={order.deliveryMethod}
            paymentMethod={order.paymentMethod}
            label={ORDER_STATE_LABEL[order.state] ?? order.state}
            meta={ago(order.updatedAt, now).toLowerCase()}
          />
          <p className="text-[13px] text-[var(--text-muted)] lg:hidden">
            {order.paymentMethod ? (PAYMENT_SHORT[order.paymentMethod] ?? order.paymentMethod) : ''}{' '}
            · {PAYMENT_STATE_LABEL[order.paymentState] ?? order.paymentState}
          </p>
        </div>

        <ChevronRight
          size={16}
          strokeWidth={1.75}
          aria-hidden
          className="hidden text-[var(--text-muted)] lg:col-start-6 lg:row-start-1 lg:block"
        />
      </Link>
    </li>
  );
}

/** Lower case, no Vietnamese accents, one UTF-16 unit per unit so indexes line up with `text`. */
function fold(text: string) {
  return text
    .split('')
    .map((c) =>
      c === 'đ' || c === 'Đ' ? 'd' : c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() || c,
    )
    .join('');
}

/** Bolds the first part of `text` that matches the search, ignoring case and accents. */
function Highlight({ text, q }: { text: string; q: string }) {
  const needle = fold(q.trim());
  const at = needle ? fold(text).indexOf(needle) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[3px] bg-[var(--status-warning-bg)] px-0.5 font-semibold text-inherit">
        {text.slice(at, at + needle.length)}
      </mark>
      {text.slice(at + needle.length)}
    </>
  );
}

function Surface({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
      {children}
    </div>
  );
}
