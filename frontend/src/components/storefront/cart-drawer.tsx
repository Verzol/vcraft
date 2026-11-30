'use client';

import { ArrowRight, ShoppingBag } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect } from 'react';
import { useStorefront } from '@/components/providers/storefront-provider';
import { formatVnd } from '@/lib/catalog-data';
import { CartLine, UndoRow, WorkshopLabel } from './cart-line';
import { DrawerEmpty, SideDrawer } from './side-drawer';

/**
 * Quick cart: slides in from the right when the buyer asks for it (cart icon, "Xem giỏ hàng" in the
 * add popover) — never by itself when adding. Review and change quantities here; choosing items and
 * "Mua hàng" per workshop happen on /cart (UC-30 BR-4).
 */
export function CartDrawer() {
  const { cartLines, groups, cartSections, unavailableRows, removedLines, cartOpen, setCartOpen, removeFromCart, undoRemove, clearRemoved } =
    useStorefront();
  const total = groups.reduce((sum, g) => sum + g.total, 0);
  const close = useCallback(() => setCartOpen(false), [setCartOpen]);
  const unavailableCount = unavailableRows.filter((row) => !row.removed).length;

  // Undo rows belong to this visit of the drawer.
  useEffect(() => {
    if (!cartOpen) clearRemoved();
  }, [cartOpen, clearRemoved]);

  const footer =
    groups.length > 0 ? (
      <>
        <div className="flex items-baseline justify-between">
          <span className="text-[14px] text-[var(--text-secondary)]">Tạm tính</span>
          <span className="price-tabular text-[18px] font-bold">{formatVnd(total)}</span>
        </div>
        <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
          {groups.length > 1
            ? `Hàng từ ${groups.length} xưởng, mỗi xưởng thanh toán riêng. Chưa gồm phí giao.`
            : 'Chưa gồm phí giao, tính ở bước thanh toán.'}
        </p>
        <Link
          href="/cart"
          onClick={close}
          className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--cta-bg)] text-[15px] font-semibold text-[var(--cta-fg)] shadow-[var(--shadow-cta)] hover:bg-[var(--cta-hover)]"
        >
          Xem giỏ hàng & thanh toán
          <ArrowRight className="h-4 w-4" />
        </Link>
        <button
          type="button"
          onClick={close}
          className="mt-2 w-full rounded-full py-2 text-[14px] font-medium text-[var(--brand-bamboo)] hover:bg-[var(--bg-subtle)]"
        >
          Tiếp tục xem hàng
        </button>
      </>
    ) : undefined;

  return (
    <SideDrawer open={cartOpen} onClose={close} title="Giỏ hàng" count={`${cartLines} món`} footer={footer}>
      {cartLines === 0 ? (
        <div className="flex h-full flex-col">
          {removedLines.length > 0 && (
            <ul className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
              {removedLines.map((item) => (
                <UndoRow key={item.key} verb="Đã xóa" name={item.product.name} onUndo={() => undoRemove(item.key)} />
              ))}
            </ul>
          )}
          <div className="flex-1">
            <DrawerEmpty
              icon={<ShoppingBag className="h-6 w-6" strokeWidth={1.5} />}
              title="Giỏ hàng của bạn đang trống"
              body="Đèn mây, khay trà, giỏ đan tay có sẵn từ các xưởng làng Phú Vinh."
              action={
                <Link
                  href="/products"
                  onClick={close}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 text-[14.5px] font-medium text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
                >
                  Xem sản phẩm
                  <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
          </div>
        </div>
      ) : (
        <>
          {cartSections.map(({ workshopId, group, rows }) => (
            <section key={workshopId} className="border-b border-[var(--border-subtle)] py-3 last:border-b-0">
              {group && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <WorkshopLabel name={group.workshopName} verified={group.workshopVerified} className="text-[14px]" />
                  <span className="price-tabular shrink-0 text-[13px] text-[var(--text-secondary)]">{formatVnd(group.total)}</span>
                </div>
              )}
              <ul className="divide-y divide-[var(--border-subtle)]">
                {rows.map(({ item, removed }) =>
                  removed ? (
                    <UndoRow key={item.key} verb="Đã xóa" name={item.product.name} onUndo={() => undoRemove(item.key)} />
                  ) : (
                    <CartLine key={item.key} item={item} variant="compact" />
                  ),
                )}
              </ul>
            </section>
          ))}

          {unavailableRows.length > 0 && (
            <section className="py-3">
              {unavailableCount > 0 && (
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Không khả dụng ({unavailableCount})
                </p>
              )}
              <ul>
                {unavailableRows.map(({ item, reason, removed }) =>
                  removed ? (
                    <UndoRow key={item.key} verb="Đã xóa" name={item.product.name} onUndo={() => undoRemove(item.key)} />
                  ) : (
                    <li key={item.key} className="flex items-center gap-3 py-2.5">
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--bg-subtle)] opacity-60">
                        <Image src={item.product.image} alt="" fill sizes="48px" className="object-cover grayscale" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] text-[var(--text-secondary)]">{item.product.name}</p>
                        <p className="text-[12px] font-medium text-[var(--status-danger-fg)]">{reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.key)}
                        className="shrink-0 rounded-full px-2.5 py-1 text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                      >
                        Xóa
                      </button>
                    </li>
                  ),
                )}
              </ul>
            </section>
          )}
        </>
      )}
    </SideDrawer>
  );
}
