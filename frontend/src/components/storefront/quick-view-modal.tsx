'use client';

import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Heart,
  Minus,
  Plus,
  QrCode,
  Ruler,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { requestForProduct } from '@/lib/rfq-links';
import { useEffect, useState } from 'react';
import { useStorefront } from '@/components/providers/storefront-provider';
import { formatVnd, getDiscountPercent } from '@/lib/catalog-data';
import { cn } from '@/lib/cn';

export function QuickViewModal() {
  const { quickViewProduct, setQuickViewProduct, addToCart, isWishlisted, toggleWishlist } =
    useStorefront();
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [prevProduct, setPrevProduct] = useState(quickViewProduct);

  // Reset quantity and gallery when another product opens; done during render, not in an effect.
  if (quickViewProduct !== prevProduct) {
    setPrevProduct(quickViewProduct);
    if (quickViewProduct) {
      setQuantity(1);
      setActiveImage(0);
    }
  }

  useEffect(() => {
    if (!quickViewProduct) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setQuickViewProduct(null);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [quickViewProduct, setQuickViewProduct]);

  const images = quickViewProduct ? [quickViewProduct.image, quickViewProduct.secondaryImage] : [];
  const discount = quickViewProduct ? getDiscountPercent(quickViewProduct) : null;
  const saved = quickViewProduct ? isWishlisted(quickViewProduct.id) : false;

  return (
    <AnimatePresence>
      {quickViewProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Xem nhanh ${quickViewProduct.name}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setQuickViewProduct(null)}
            className="fixed inset-0 bg-[color-mix(in_oklab,var(--ink-primary)_35%,transparent)] backdrop-blur-[3px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="relative z-10 grid max-h-[90vh] w-full max-w-[860px] overflow-y-auto rounded-[var(--radius-lg)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] md:grid-cols-[1.02fr_1fr]"
          >
            <button
              type="button"
              onClick={() => setQuickViewProduct(null)}
              aria-label="Đóng cửa sổ xem nhanh"
              className="absolute right-4 top-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-surface)]/90 text-[var(--text-secondary)] shadow-xs backdrop-blur-xs transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Left image gallery */}
            <div className="flex flex-col bg-[var(--bg-warm-tint)] p-5">
              <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-md)] bg-[var(--bg-subtle)]">
                <Image
                  src={images[activeImage] ?? quickViewProduct.image}
                  alt={quickViewProduct.name}
                  fill
                  sizes="(max-width: 768px) 90vw, 420px"
                  className="object-cover"
                />
                {quickViewProduct.hasQrTrace && (
                  <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)]/95 px-3 py-1.5 text-xs font-medium text-[var(--brand-bamboo)] shadow-xs backdrop-blur-xs">
                    <QrCode className="h-3.5 w-3.5" />
                    Lô {quickViewProduct.qrBatchCode} · Có tem truy xuất QR
                  </span>
                )}
              </div>

              <div className="mt-3 flex gap-2.5">
                {images.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(idx)}
                    className={cn(
                      'relative h-16 w-16 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] transition-all',
                      activeImage === idx
                        ? 'ring-2 ring-[var(--brand-bamboo)] ring-offset-2 ring-offset-[var(--bg-warm-tint)]'
                        : 'opacity-70 hover:opacity-100',
                    )}
                  >
                    <Image src={src} alt="" fill sizes="64px" className="object-cover" />
                  </button>
                ))}
              </div>
            </div>

            {/* Right details */}
            <div className="flex flex-col p-6 sm:p-7">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-bamboo-soft)] px-2.5 py-1 font-medium text-[var(--brand-bamboo)]">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {quickViewProduct.workshopName}
                </span>
                <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--text-secondary)]">
                  {quickViewProduct.categoryName}
                </span>
              </div>

              <h2 className="mt-3 font-display text-[22px] font-bold leading-snug text-[var(--text-primary)]">
                {quickViewProduct.name}
              </h2>

              <div className="mt-2 flex items-center gap-3 text-sm">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                  <Star className="h-4 w-4 fill-[var(--rattan-honey)] text-[var(--rattan-honey)]" />
                  {quickViewProduct.rating.toFixed(1)}
                </span>
                <span className="text-[var(--text-muted)]">
                  {quickViewProduct.reviewCount} đánh giá · Đã bán {quickViewProduct.soldCount}
                </span>
              </div>

              <div className="mt-4 flex items-baseline gap-2.5">
                <span className="price-tabular text-[26px] font-bold text-[var(--brand-bamboo)]">
                  {formatVnd(quickViewProduct.price)}
                </span>
                {quickViewProduct.originalPrice && (
                  <span className="price-tabular text-sm text-[var(--text-muted)] line-through">
                    {formatVnd(quickViewProduct.originalPrice)}
                  </span>
                )}
                {discount && (
                  <span className="rounded-full bg-[var(--accent-terracotta-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-terracotta)]">
                    Tiết kiệm {discount}%
                  </span>
                )}
              </div>

              <p className="mt-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {quickViewProduct.description}
              </p>

              {/* Craft specs */}
              <div className="mt-4 grid grid-cols-2 gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-warm-tint)] p-3 text-xs">
                <div>
                  <span className="text-[var(--text-muted)]">Chất liệu</span>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {quickViewProduct.material}
                  </p>
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">Kỹ thuật đan</span>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {quickViewProduct.technique}
                  </p>
                </div>
                <div className="col-span-2 flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2 text-[var(--text-secondary)]">
                  <Ruler className="h-3.5 w-3.5 text-[var(--brand-rattan)]" />
                  <span>{quickViewProduct.dimensions}</span>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                {quickViewProduct.kind === 'CUSTOM_ONLY' ? (
                  <Link
                    href={requestForProduct(quickViewProduct.id)}
                    onClick={() => setQuickViewProduct(null)}
                    className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--brand-rattan)] px-6 text-sm font-semibold text-white transition-opacity hover:opacity-95"
                  >
                    <Sparkles className="h-4 w-4" />
                    Gửi yêu cầu đặt làm riêng
                  </Link>
                ) : (
                  <>
                    <div className="inline-flex h-12 items-center rounded-full bg-[var(--bg-subtle)] px-1.5">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Giảm số lượng"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="price-tabular min-w-[32px] text-center text-sm font-semibold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(quickViewProduct.stock, q + 1))}
                        disabled={quantity >= quickViewProduct.stock}
                        aria-label="Tăng số lượng"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        // The header popover confirms; the drawer opens only when the buyer asks for it.
                        void addToCart(quickViewProduct.id, { quantity }).then(
                          (ok) => ok && setQuickViewProduct(null),
                        );
                      }}
                      disabled={quickViewProduct.stock <= 0}
                      className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 text-sm font-semibold text-[var(--cta-fg)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:bg-[var(--bg-hover)] disabled:text-[var(--text-muted)] disabled:shadow-none"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      {quickViewProduct.stock <= 0 ? 'Hết hàng' : 'Thêm vào giỏ'}
                    </button>
                    {quickViewProduct.stock > 0 && quickViewProduct.stock <= 5 && (
                      <p className="w-full text-[12.5px] font-medium text-[var(--status-warning-fg)]">
                        Chỉ còn {quickViewProduct.stock} sản phẩm
                      </p>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => toggleWishlist(quickViewProduct)}
                  aria-label="Lưu yêu thích"
                  className={cn(
                    'inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-subtle)] transition-colors hover:bg-[var(--bg-hover)]',
                    saved ? 'text-[var(--accent-terracotta)]' : 'text-[var(--text-secondary)]',
                  )}
                >
                  <Heart className={cn('h-5 w-5', saved && 'fill-current')} strokeWidth={1.75} />
                </button>
              </div>

              <p className="mt-4 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Truck className="h-3.5 w-3.5 text-[var(--brand-bamboo)]" />
                {quickViewProduct.leadTime}
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
