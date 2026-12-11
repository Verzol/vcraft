'use client';

import { ArrowLeft, ArrowRight, Banknote, PackageCheck, RotateCw, ShoppingBag, Store, Truck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useStorefront, type CartGroup, type CartRow } from '@/components/providers/storefront-provider';
import { formatVnd } from '@/lib/catalog-data';
import { CartLine, CartThumb, UndoRow, WorkshopLabel } from './cart-line';

/**
 * Cart page (UC-30): one block per workshop with tick boxes, its own subtotal and "Mua hàng"
 * (one workshop per checkout, BR-4), then "Không khả dụng" with reasons (BR-5).
 * Layout follows the Vietnamese marketplaces buyers already know (Shopee, Tiki, Lazada):
 * shop header with a "select all" box, unit price / quantity / total columns on desktop.
 */
export function CartPage() {
  const {
    cartReady,
    cartError,
    reloadCart,
    cartLines,
    groups,
    cartSections,
    unavailableRows,
    removedLines,
    removeFromCart,
    undoRemove,
    canUseCart,
  } = useStorefront();
  const unavailableCount = unavailableRows.filter((row) => !row.removed).length;

  if (!cartReady) {
    return (
      <Shell>
        <div aria-label="Đang tải giỏ hàng" className="space-y-4">
          <div className="h-48 animate-pulse rounded-[var(--radius-md)] bg-[var(--bg-subtle)]" />
          <div className="h-32 animate-pulse rounded-[var(--radius-md)] bg-[var(--bg-subtle)]" />
        </div>
      </Shell>
    );
  }

  if (!canUseCart) {
    return (
      <Shell>
        <EmptyCard title="Tài khoản quản trị không dùng được chức năng mua hàng." body="ERR-UC30-05 · Đăng nhập bằng tài khoản người mua để dùng giỏ hàng." />
      </Shell>
    );
  }

  // Alt-08 (ERR-UC30-04): the cart on screen stays; the error and retry sit above it.
  const errorBar = cartError ? (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--status-danger-bg)] px-5 py-3.5 text-[14px] text-[var(--status-danger-fg)]"
    >
      <span>{cartError}</span>
      <button
        type="button"
        onClick={reloadCart}
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-4 text-[13.5px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--border)] hover:bg-[var(--bg-subtle)]"
      >
        <RotateCw className="h-4 w-4" strokeWidth={1.75} />
        Thử lại
      </button>
    </div>
  ) : null;

  if (cartLines === 0) {
    return (
      <Shell>
        {errorBar}
        {removedLines.length > 0 && (
          <ul className="mb-4 divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] bg-[var(--bg-surface)] ring-1 ring-[var(--border-subtle)]">
            {removedLines.map((item) => (
              <UndoRow key={item.key} verb="Đã xóa" name={item.product.name} onUndo={() => undoRemove(item.key)} className="px-5" />
            ))}
          </ul>
        )}
        {!cartError && (
          <EmptyCard title="Giỏ hàng của bạn đang trống" body="Đèn mây, khay trà, giỏ đan tay có sẵn từ các xưởng làng Phú Vinh." action />
        )}
      </Shell>
    );
  }

  return (
    <Shell count={cartLines}>
      {errorBar}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          {/* Column labels (desktop), aligned with CartLine's grid. */}
          {groups.length > 0 && (
            <div className="hidden grid-cols-[auto_auto_minmax(0,1fr)_120px_132px_120px_auto] items-center gap-x-3 rounded-[var(--radius-md)] bg-[var(--bg-surface)] px-5 py-3 text-[13px] text-[var(--text-muted)] ring-1 ring-[var(--border-subtle)] md:grid">
              <span className="col-span-3">Sản phẩm</span>
              <span className="text-right">Đơn giá</span>
              <span className="text-center">Số lượng</span>
              <span className="text-right">Thành tiền</span>
              <span className="w-8" />
            </div>
          )}

          {cartSections.map(({ workshopId, group, rows }) =>
            group ? (
              <WorkshopGroup key={workshopId} group={group} rows={rows} />
            ) : (
              // Every line of this workshop was just removed: keep only the undo rows where the block was.
              <ul
                key={workshopId}
                className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] bg-[var(--bg-surface)] ring-1 ring-[var(--border-subtle)]"
              >
                {rows.map(({ item }) => (
                  <UndoRow key={item.key} verb="Đã xóa" name={item.product.name} onUndo={() => undoRemove(item.key)} className="px-4 sm:px-5" />
                ))}
              </ul>
            ),
          )}

          {unavailableRows.length > 0 && (
            <section className="rounded-[var(--radius-md)] bg-[var(--bg-surface)] ring-1 ring-[var(--border-subtle)]">
              {unavailableCount > 0 && (
                <header className="border-b border-[var(--border-subtle)] px-5 py-3.5">
                  <h2 className="text-[15px] font-semibold">Không khả dụng ({unavailableCount})</h2>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Chưa mua được lúc này. Món sẽ tự quay lại khi xưởng có hàng hoặc mở bán lại.
                  </p>
                </header>
              )}
              <ul className="divide-y divide-[var(--border-subtle)]">
                {unavailableRows.map(({ item, reason, removed }) =>
                  removed ? (
                    <UndoRow key={item.key} verb="Đã xóa" name={item.product.name} onUndo={() => undoRemove(item.key)} className="px-5" />
                  ) : (
                    <li key={item.key} className="flex items-center gap-3 px-5 py-3.5">
                      <CartThumb src={item.product.image} className="h-14 w-14" muted />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14.5px] text-[var(--text-secondary)]">{item.product.name}</p>
                        <p className="text-[12.5px] text-[var(--text-muted)]">{item.product.workshopName}</p>
                      </div>
                      <span className="hidden rounded-full bg-[var(--status-danger-bg)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--status-danger-fg)] sm:inline">
                        {reason}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.key)}
                        className="shrink-0 rounded-full px-3 py-1.5 text-[13.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                      >
                        Xóa
                      </button>
                    </li>
                  ),
                )}
              </ul>
            </section>
          )}
        </div>

        <HowItWorks groupCount={groups.length} />
      </div>
    </Shell>
  );
}

function WorkshopGroup({ group, rows }: { group: CartGroup; rows: CartRow[] }) {
  const { setGroupSelected, checkoutGroup, undoRemove } = useStorefront();
  const allBox = useRef<HTMLInputElement>(null);
  const all = group.selected.length === group.items.length;
  const none = group.selected.length === 0;

  useEffect(() => {
    if (allBox.current) allBox.current.indeterminate = !all && !none;
  }, [all, none]);

  return (
    <section
      id={`xuong-${group.workshopId}`}
      aria-label={group.workshopName}
      className="overflow-hidden rounded-[var(--radius-md)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)]"
    >
      <header className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5">
        <input
          ref={allBox}
          type="checkbox"
          checked={all}
          onChange={() => setGroupSelected(group.workshopId, !all)}
          aria-label={`Chọn tất cả món của ${group.workshopName}`}
          className="h-[18px] w-[18px] accent-[var(--brand-bamboo)]"
        />
        <WorkshopLabel name={group.workshopName} verified={group.workshopVerified} className="text-[15px]" />
      </header>

      <ul className="divide-y divide-[var(--border-subtle)]">
        {rows.map(({ item, removed }) =>
          removed ? (
            <UndoRow key={item.key} verb="Đã xóa" name={item.product.name} onUndo={() => undoRemove(item.key)} className="px-4 sm:px-5" />
          ) : (
            <CartLine key={item.key} item={item} variant="full" />
          ),
        )}
      </ul>

      <footer className="flex flex-wrap items-center justify-end gap-x-5 gap-y-3 border-t border-[var(--border-subtle)] bg-[var(--bg-warm-tint)] px-4 py-3.5 sm:px-5">
        <p className="text-[14px] text-[var(--text-secondary)]">
          Tạm tính ({group.selected.length} món):{' '}
          <span className="price-tabular text-[19px] font-bold text-[var(--text-primary)]">{formatVnd(group.subtotal)}</span>
        </p>
        <button
          type="button"
          onClick={() => checkoutGroup(group.workshopId)}
          disabled={none}
          className="inline-flex h-11 min-w-[148px] items-center justify-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 text-[14.5px] font-semibold text-[var(--cta-fg)] shadow-[var(--shadow-cta)] hover:bg-[var(--cta-hover)] disabled:bg-[var(--bg-hover)] disabled:text-[var(--text-muted)] disabled:shadow-none"
        >
          Mua hàng
          <ArrowRight className="h-4 w-4" />
        </button>
        {none && <p className="w-full text-right text-[12.5px] text-[var(--text-muted)]">Chọn ít nhất một món để mua.</p>}
      </footer>
    </section>
  );
}

/** What happens next, so buyers are not surprised at checkout (BRD 08: one workshop per order, fees at UC-31). */
function HowItWorks({ groupCount }: { groupCount: number }) {
  const rows = [
    {
      icon: Store,
      title: groupCount > 1 ? `Hàng từ ${groupCount} xưởng` : 'Mỗi đơn một xưởng',
      body: 'Mỗi xưởng tự đóng gói và giao, nên mỗi lần thanh toán món của một xưởng.',
    },
    { icon: Truck, title: 'Phí giao tính ở bước thanh toán', body: 'Nhận tại xưởng hoặc xưởng giao tận nơi, tùy xưởng bật.' },
    { icon: Banknote, title: 'Thanh toán', body: 'Khi nhận hàng (COD) hoặc qua ZaloPay.' },
    { icon: PackageCheck, title: 'Thêm vào giỏ chưa giữ hàng', body: 'Hàng được giữ cho bạn khi đặt đơn.' },
  ];
  return (
    <aside className="rounded-[var(--radius-md)] bg-[var(--bg-surface)] p-5 ring-1 ring-[var(--border-subtle)] lg:sticky lg:top-[128px]">
      <h2 className="font-display text-[16px] font-semibold">Mua hàng trên vCraft</h2>
      <ul className="mt-3 space-y-3.5">
        {rows.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex gap-3">
            <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--brand-bamboo)]" strokeWidth={1.75} />
            <div>
              <p className="text-[14px] font-medium">{title}</p>
              <p className="text-[13px] text-[var(--text-secondary)]">{body}</p>
            </div>
          </li>
        ))}
      </ul>
      <Link
        href="/products"
        className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--brand-bamboo)] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Tiếp tục mua sắm
      </Link>
    </aside>
  );
}

function Shell({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <div className="mx-auto max-w-[var(--page-max)] px-4 pb-8 pt-8 sm:px-6">
      <h1 className="font-display text-[28px] font-bold">
        Giỏ hàng{count ? <span className="ml-2 text-[18px] font-medium text-[var(--text-muted)]">({count} món)</span> : null}
      </h1>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function EmptyCard({ title, body, action }: { title: string; body: string; action?: boolean }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-lg)] bg-[var(--bg-surface)] px-6 py-16 text-center ring-1 ring-[var(--border-subtle)]">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--brand-rattan)]">
        <ShoppingBag className="h-6 w-6" strokeWidth={1.5} />
      </span>
      <h2 className="mt-4 font-display text-[18px] font-semibold">{title}</h2>
      <p className="mt-1.5 max-w-[360px] text-[14.5px] text-[var(--text-secondary)]">{body}</p>
      {action && (
        <Link
          href="/products"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 text-[14.5px] font-medium text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
        >
          Xem sản phẩm
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
