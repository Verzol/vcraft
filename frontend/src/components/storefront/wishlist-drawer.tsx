'use client';

import { ArrowRight, Check, Heart, Plus, Sparkles } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { requestForProduct } from '@/lib/rfq-links';
import { useCallback, useEffect } from 'react';
import { useStorefront } from '@/components/providers/storefront-provider';
import { formatVnd, type StoreProduct } from '@/lib/catalog-data';
import { UndoRow } from './cart-line';
import { DrawerEmpty, SideDrawer } from './side-drawer';

/**
 * Wishlist panel: opens from the heart in the header, same shell as the cart. Each saved item can go
 * straight to the cart (the most common next step on marketplaces) or be removed (a "Hoàn tác" row
 * stays in its place for a few seconds).
 * "Xem trang yêu thích" opens the full /wishlist page.
 * Wishlist is outside MVP1 (BRD 02), so it is kept in this browser only.
 */
export function WishlistDrawer() {
  const {
    wishlistProducts,
    wishlistRows,
    wishlistOpen,
    setWishlistOpen,
    undoUnsave,
    clearRemoved,
  } = useStorefront();
  const close = useCallback(() => setWishlistOpen(false), [setWishlistOpen]);
  const count = wishlistProducts.length;
  const removedRows = wishlistRows.filter((row) => row.removed);

  // Undo rows belong to this visit of the panel.
  useEffect(() => {
    if (!wishlistOpen) clearRemoved();
  }, [wishlistOpen, clearRemoved]);

  const undoRow = (product: StoreProduct) => (
    <UndoRow
      key={product.id}
      verb="Đã bỏ"
      name={product.name}
      onUndo={() => undoUnsave(product.id)}
    />
  );

  const footer =
    count > 0 ? (
      <Link
        href="/wishlist"
        onClick={close}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] text-[15px] font-semibold hover:bg-[var(--bg-subtle)]"
      >
        Xem trang yêu thích
        <ArrowRight className="h-4 w-4" />
      </Link>
    ) : undefined;

  return (
    <SideDrawer
      open={wishlistOpen}
      onClose={close}
      title="Yêu thích"
      count={`${count} sản phẩm`}
      footer={footer}
    >
      {count === 0 ? (
        <div className="flex h-full flex-col">
          {removedRows.length > 0 && (
            <ul className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
              {removedRows.map(({ product }) => undoRow(product))}
            </ul>
          )}
          <div className="flex-1">
            <DrawerEmpty
              icon={<Heart className="h-6 w-6" strokeWidth={1.5} />}
              title="Chưa lưu sản phẩm nào"
              body="Bấm hình trái tim trên sản phẩm để lưu lại xem sau."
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
        <ul className="divide-y divide-[var(--border-subtle)]">
          {wishlistRows.map(({ product, removed }) =>
            removed ? (
              undoRow(product)
            ) : (
              <WishlistRow key={product.id} product={product} onNavigate={close} />
            ),
          )}
        </ul>
      )}
    </SideDrawer>
  );
}

function WishlistRow({ product, onNavigate }: { product: StoreProduct; onNavigate: () => void }) {
  const {
    addToCart,
    toggleWishlist,
    quantityInCart,
    setWishlistOpen,
    setCartOpen,
    setQuickViewProduct,
  } = useStorefront();
  const inCart = quantityInCart(product.id);
  const isCustom = product.kind !== 'READY';
  const soldOut = !isCustom && product.stock <= 0;

  const openProduct = () => {
    setWishlistOpen(false);
    setQuickViewProduct(product);
  };

  let action: React.ReactNode;
  if (isCustom) {
    action = (
      <Link
        href={requestForProduct(product.id)}
        onClick={onNavigate}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--brand-rattan-soft)] px-3.5 text-[13px] font-medium text-[var(--brand-rattan)] hover:bg-[var(--brand-rattan)] hover:text-white"
      >
        <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
        Đặt làm riêng
      </Link>
    );
  } else if (soldOut) {
    action = (
      <span className="text-[13px] font-medium text-[var(--status-danger-fg)]">Hết hàng</span>
    );
  } else if (inCart > 0) {
    // Already in the cart: one click takes the buyer there instead of adding blindly again.
    action = (
      <button
        type="button"
        onClick={() => {
          setWishlistOpen(false);
          setCartOpen(true);
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--brand-bamboo-soft)] px-3.5 text-[13px] font-medium text-[var(--brand-bamboo)] hover:bg-[color-mix(in_oklab,var(--brand-bamboo-soft),var(--brand-bamboo)_12%)]"
      >
        <Check className="h-3.5 w-3.5" strokeWidth={2} />
        Trong giỏ ({inCart})
      </button>
    );
  } else {
    action = (
      <button
        type="button"
        onClick={() => {
          // Silent: the button itself turns into "Trong giỏ (n)", so no header popover behind the overlay.
          void addToCart(product.id, { silent: true });
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--cta-bg)] px-3.5 text-[13px] font-medium text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={2} />
        Thêm vào giỏ
      </button>
    );
  }

  return (
    <li className="flex gap-3 py-3.5">
      <button
        type="button"
        onClick={openProduct}
        aria-label={`Xem nhanh ${product.name}`}
        className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-subtle)]"
      >
        <Image
          src={product.image}
          alt=""
          fill
          sizes="72px"
          className={soldOut ? 'object-cover opacity-60 grayscale' : 'object-cover'}
        />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[12px] text-[var(--text-muted)]">{product.workshopName}</p>
            <button
              type="button"
              onClick={openProduct}
              className="line-clamp-2 text-left text-[14px] font-medium leading-snug hover:text-[var(--brand-bamboo)]"
            >
              {product.name}
            </button>
          </div>
          <button
            type="button"
            onClick={() => toggleWishlist(product, { inline: true })}
            aria-label={`Bỏ ${product.name} khỏi yêu thích`}
            className="-mr-1.5 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-soft)]"
          >
            <Heart className="h-4 w-4 fill-current" strokeWidth={1.75} />
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="price-tabular text-[14.5px] font-semibold">
            {isCustom ? (
              <span className="text-[13px] font-normal text-[var(--text-secondary)]">
                Báo giá theo yêu cầu
              </span>
            ) : (
              formatVnd(product.price)
            )}
          </span>
          {action}
        </div>
      </div>
    </li>
  );
}
