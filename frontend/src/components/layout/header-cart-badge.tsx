'use client';

import { CircleCheck, ShoppingBag, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useStorefront } from '@/components/providers/storefront-provider';
import { WorkshopLabel } from '@/components/storefront/cart-line';
import { formatVnd } from '@/lib/catalog-data';
import { CountBubble, iconButtonClass } from './icon-button';

const AUTO_CLOSE_MS = 5000;

/**
 * Cart icon in the storefront header.
 * - Click: opens the quick cart drawer.
 * - After "Thêm vào giỏ" (UC-30 step 3): a small card drops from the icon (Tiki / Shopify style) with
 *   the item, that workshop's subtotal, "Xem giỏ hàng" (drawer) and "Thanh toán" (/cart). The buyer
 *   stays on the page; the card closes by itself after 5 s, but not while the pointer or focus is on it.
 * - Hidden for Admin (BR-9: Admin has no cart).
 */
export function HeaderCartBadge() {
  const { cartLines, setCartOpen, lastAdded, dismissLastAdded, groups, canUseCart } = useStorefront();
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  // Auto close, paused while hovered or focused.
  useEffect(() => {
    if (!lastAdded || paused) return;
    const timer = window.setTimeout(dismissLastAdded, AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [lastAdded, paused, dismissLastAdded]);

  // Escape or a click elsewhere closes it.
  useEffect(() => {
    if (!lastAdded) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismissLastAdded();
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) dismissLastAdded();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [lastAdded, dismissLastAdded]);

  if (!canUseCart) return null;

  const product = lastAdded?.product;
  const group = product ? groups.find((g) => g.workshopId === product.workshopId) : undefined;
  const label = cartLines > 99 ? '99+' : String(cartLines);

  return (
    <div
      ref={root}
      className="relative"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setPaused(false);
      }}
    >
      <button
        type="button"
        onClick={() => {
          dismissLastAdded();
          setCartOpen(true);
        }}
        aria-label={`Giỏ hàng, ${label} món`}
        className={iconButtonClass}
      >
        {/* A small bump each time something is added. */}
        <motion.span
          key={lastAdded?.id ?? 0}
          className="inline-flex"
          animate={lastAdded && !reduced ? { scale: [1, 1.22, 0.94, 1] } : undefined}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        >
          <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.6} />
        </motion.span>
        <CountBubble count={cartLines} tone="bamboo" />
      </button>

      <AnimatePresence>
        {lastAdded && product && (
          <motion.div
            key={lastAdded.id}
            role="status"
            aria-live="polite"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'top right' }}
            className="fixed inset-x-3 top-[76px] z-50 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[340px]"
          >
            <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
              <p className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--brand-bamboo)]">
                <CircleCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />
                Đã thêm vào giỏ hàng
              </p>
              <button
                type="button"
                onClick={dismissLastAdded}
                aria-label="Đóng"
                className="-mr-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex gap-3 px-4 pb-3">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-subtle)]">
                <Image src={product.image} alt="" fill sizes="56px" className="object-cover" />
              </div>
              <div className="min-w-0">
                <p className="line-clamp-2 text-[14px] font-medium leading-snug">{product.name}</p>
                <p className="price-tabular mt-0.5 text-[13px] text-[var(--text-secondary)]">
                  {formatVnd(product.price)} × {lastAdded.quantity}
                </p>
              </div>
            </div>

            {group && (
              <div className="mx-4 border-t border-[var(--border-subtle)] py-2.5 text-[13px]">
                <WorkshopLabel name={group.workshopName} verified={group.workshopVerified} className="max-w-full text-[13px] font-medium" />
                <p className="mt-0.5 pl-[22px] text-[var(--text-secondary)]">
                  Trong giỏ: {group.items.length} món ·{' '}
                  <b className="price-tabular font-semibold text-[var(--text-primary)]">{formatVnd(group.total)}</b>
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 px-4 pb-4 pt-1">
              <button
                type="button"
                onClick={() => {
                  dismissLastAdded();
                  setCartOpen(true);
                }}
                className="inline-flex h-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-surface)] text-[14px] font-medium hover:bg-[var(--bg-subtle)]"
              >
                Xem giỏ hàng ({label})
              </button>
              <Link
                href="/cart"
                onClick={dismissLastAdded}
                className="inline-flex h-10 items-center justify-center rounded-full bg-[var(--cta-bg)] text-[14px] font-medium text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
              >
                Thanh toán
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
