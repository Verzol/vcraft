'use client';

import { BadgeCheck, Check, ImageOff, Minus, Plus, Store, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useStorefront, type CartItem } from '@/components/providers/storefront-provider';
import { formatVnd } from '@/lib/catalog-data';
import { cn } from '@/lib/cn';

/** Few left: say so before the buyer hits the limit. */
const LOW_STOCK = 5;

/**
 * − [n] + stepper. Typing is allowed (Shopee/Tiki do it); the value is checked on blur/Enter:
 * not a whole number ≥ 1 → ERR-UC30-02, above stock → capped with ERR-UC30-01 (provider).
 * "−" stops at 1: removing is the trash button (UC-30 Alt-03).
 */
export function QuantityStepper({
  value,
  max,
  onChange,
  label,
  size = 'md',
}: {
  value: number;
  max: number;
  onChange: (next: number) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  const [prevValue, setPrevValue] = useState(value);
  const [draft, setDraft] = useState(String(value));
  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(String(value));
  }

  const commit = () => {
    const trimmed = draft.trim();
    const parsed = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
    if (parsed === value) return;
    onChange(parsed);
    if (!Number.isInteger(parsed) || parsed < 1) setDraft(String(value));
  };

  const button = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--bg-surface)]',
        size === 'sm' ? 'p-0.5' : 'p-1',
      )}
    >
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={value <= 1}
        aria-label={`Giảm số lượng ${label}`}
        className={cn(button, 'inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:hover:bg-transparent')}
      >
        <Minus className="h-3.5 w-3.5" strokeWidth={2} />
      </button>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        inputMode="numeric"
        aria-label={`Số lượng ${label}`}
        className={cn(
          'price-tabular w-9 bg-transparent text-center font-semibold outline-none focus:rounded-md focus:ring-2 focus:ring-[color-mix(in_oklab,var(--brand-bamboo)_25%,transparent)]',
          size === 'sm' ? 'text-[13px]' : 'text-[14px]',
        )}
      />
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={`Tăng số lượng ${label}`}
        className={cn(button, 'inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:hover:bg-transparent')}
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={2} />
      </button>
    </div>
  );
}

/** Product photo from the API, or a quiet placeholder when the product has none yet. */
export function CartThumb({
  src,
  className,
  muted = false,
}: {
  src: string | null;
  className: string;
  muted?: boolean;
}) {
  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-subtle)]',
        muted && 'opacity-60',
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- asset URLs come from the API (MinIO or the content route)
        <img src={src} alt="" className={cn('h-full w-full object-cover', muted && 'grayscale')} />
      ) : (
        <ImageOff className="h-5 w-5 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
      )}
    </div>
  );
}

/** Group heading: the workshop that will fulfil these items (one order per workshop). */
export function WorkshopLabel({ name, verified, className }: { name: string; verified: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 font-semibold text-[var(--text-primary)]', className)}>
      <Store className="h-4 w-4 shrink-0 text-[var(--brand-rattan)]" strokeWidth={1.75} />
      <span className="truncate">{name}</span>
      {verified && (
        <BadgeCheck className="h-4 w-4 shrink-0 text-[var(--brand-bamboo)]" strokeWidth={1.8} aria-label="BQL đã xác minh" />
      )}
    </span>
  );
}

function StockHint({ stock, quantity }: { stock: number; quantity: number }) {
  if (stock > LOW_STOCK && quantity < stock) return null;
  return (
    <span className="text-[12px] font-medium text-[var(--status-warning-fg)]">
      {quantity >= stock ? `Đã đủ ${stock} sản phẩm còn bán` : `Chỉ còn ${stock} sản phẩm`}
    </span>
  );
}

/**
 * One cart line. `compact` = quick drawer (no tick box); `full` = cart page row with a tick box and
 * unit price / quantity / line total columns from md up.
 */
export function CartLine({ item, variant }: { item: CartItem; variant: 'compact' | 'full' }) {
  const { updateQuantity, removeFromCart, lineNotices, isSelected, toggleSelected } = useStorefront();
  const { product, quantity } = item;
  const notice = lineNotices[item.key];
  const lineTotal = formatVnd(product.price * quantity);

  const remove = (
    <button
      type="button"
      onClick={() => removeFromCart(item.key)}
      aria-label={`Xóa ${product.name} khỏi giỏ`}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-fg)]"
    >
      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
    </button>
  );

  const thumb = (sizeClass: string) => <CartThumb src={product.image} className={sizeClass} />;

  if (variant === 'compact') {
    return (
      <li className="flex gap-3 py-3">
        {thumb('h-16 w-16')}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="line-clamp-2 text-[14px] font-medium leading-snug">{product.name}</p>
              <p className="price-tabular mt-0.5 text-[13px] text-[var(--text-secondary)]">{formatVnd(product.price)}</p>
            </div>
            <span className="-mr-1.5 -mt-1">{remove}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <QuantityStepper size="sm" value={quantity} max={product.stock} onChange={(n) => updateQuantity(item.key, n)} label={product.name} />
            <span className="price-tabular text-[14px] font-semibold">{lineTotal}</span>
          </div>
          {notice ? (
            <p role="status" className="mt-1.5 text-[12px] text-[var(--status-warning-fg)]">{notice}</p>
          ) : (
            <div className="mt-1"><StockHint stock={product.stock} quantity={quantity} /></div>
          )}
        </div>
      </li>
    );
  }

  const checked = isSelected(item.key);
  return (
    <li className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 px-4 py-4 sm:px-5 md:grid-cols-[auto_auto_minmax(0,1fr)_120px_132px_120px_auto] md:items-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={() => toggleSelected(item.key)}
        aria-label={`Chọn ${product.name}`}
        className="mt-6 h-[18px] w-[18px] accent-[var(--brand-bamboo)] md:mt-0"
      />
      {thumb('h-[72px] w-[72px]')}
      <div className="min-w-0">
        <p className="line-clamp-2 text-[15px] font-medium leading-snug">{product.name}</p>
        {notice ? (
          <p role="status" className="mt-1 text-[12.5px] text-[var(--status-warning-fg)]">{notice}</p>
        ) : (
          <div className="mt-1"><StockHint stock={product.stock} quantity={quantity} /></div>
        )}
        {/* Phone: price, stepper and total sit under the name. */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 md:hidden">
          <QuantityStepper value={quantity} max={product.stock} onChange={(n) => updateQuantity(item.key, n)} label={product.name} />
          <span className="price-tabular text-[15px] font-semibold">{lineTotal}</span>
        </div>
      </div>
      <span className="price-tabular hidden text-right text-[14.5px] text-[var(--text-secondary)] md:block">
        {formatVnd(product.price)}
      </span>
      <span className="hidden justify-center md:flex">
        <QuantityStepper value={quantity} max={product.stock} onChange={(n) => updateQuantity(item.key, n)} label={product.name} />
      </span>
      <span className="price-tabular hidden text-right text-[15px] font-semibold md:block">{lineTotal}</span>
      <span className="-mr-1.5 -mt-1 md:m-0">{remove}</span>
    </li>
  );
}

/**
 * Left in place of a removed cart line or saved item for UNDO_MS (Amazon/Etsy-style), instead of a
 * toast that would float away from the list. `className` sets the padding of the list it sits in.
 */
export function UndoRow({
  name,
  verb,
  onUndo,
  className,
}: {
  name: string;
  verb: string;
  onUndo: () => void;
  className?: string;
}) {
  return (
    <li className={cn('flex min-h-11 items-center gap-2.5 py-2.5 text-[13.5px]', className)} role="status">
      <Check className="h-4 w-4 shrink-0 text-[var(--brand-bamboo)]" strokeWidth={2} aria-hidden="true" />
      <p className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
        {verb} <span className="text-[var(--text-primary)]">{name}</span>
      </p>
      <button
        type="button"
        onClick={onUndo}
        className="shrink-0 cursor-pointer rounded-[var(--radius-xs)] px-2 py-1 text-[13.5px] font-semibold text-[var(--brand-bamboo)] hover:bg-[var(--brand-bamboo-soft)]"
      >
        Hoàn tác
      </button>
    </li>
  );
}
