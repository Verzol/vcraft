'use client';

import { BadgeCheck, Eye, Heart, Plus, QrCode, Sparkles, Star } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { requestForProduct } from '@/lib/rfq-links';
import { useStorefront } from '@/components/providers/storefront-provider';
import { formatVnd, getDiscountPercent, type StoreProduct } from '@/lib/catalog-data';
import { cn } from '@/lib/cn';

/**
 * `plain` is the home page card (design-system §8): no rating, discount or status pills, since the data
 * model has none of them yet and the section heading already says what the row is. "Có mã QR" moves
 * from a pill on the photo to the workshop line.
 */
export function ProductCard({
  product,
  plain = false,
}: {
  product: StoreProduct;
  plain?: boolean;
}) {
  const { addToCart, isWishlisted, toggleWishlist, setQuickViewProduct } = useStorefront();

  const saved = isWishlisted(product.id);
  const discount = plain ? null : getDiscountPercent(product);
  const isCustom = product.kind === 'CUSTOM_ONLY';
  const soldOut = !isCustom && product.stock <= 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-[var(--radius-md)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)] transition-all duration-300 ease-[var(--ease-calm)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
      {/* Image frame */}
      <div className="relative aspect-[4/4] overflow-hidden bg-[var(--bg-subtle)]">
        <button
          type="button"
          onClick={() => setQuickViewProduct(product)}
          aria-label={`Xem nhanh ${product.name}`}
          className="block h-full w-full cursor-pointer text-left"
        >
          <Image
            src={product.image}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-all duration-500 ease-[var(--ease-calm)] group-hover:scale-[1.04]"
          />
          <Image
            src={product.secondaryImage}
            alt=""
            aria-hidden="true"
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover opacity-0 transition-opacity duration-500 ease-[var(--ease-calm)] group-hover:opacity-100"
          />
        </button>

        {/* Top-left badges (max 2 for clean restraint) */}
        {!plain && (
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
            {discount && (
              <span className="rounded-full bg-[var(--accent-terracotta)] px-2.5 py-1 text-xs font-semibold text-white shadow-xs">
                -{discount}%
              </span>
            )}
            {isCustom ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-rattan-soft)]/95 px-2.5 py-1 text-xs font-semibold text-[var(--brand-rattan)] backdrop-blur-xs">
                <Sparkles className="h-3 w-3" />
                Đặt làm riêng
              </span>
            ) : product.badges.includes('Bán chạy') && !discount ? (
              <span className="rounded-full bg-[var(--brand-bamboo)]/95 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                Bán chạy
              </span>
            ) : product.badges.includes('Mới') && !discount ? (
              <span className="rounded-full bg-[var(--brand-bamboo-soft)]/95 px-2.5 py-1 text-xs font-semibold text-[var(--brand-bamboo)] backdrop-blur-xs">
                Mới lên kệ
              </span>
            ) : null}
            {product.hasQrTrace && !isCustom && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)]/92 px-2 py-1 text-xs font-medium text-[var(--brand-bamboo)] backdrop-blur-xs">
                <QrCode className="h-3 w-3" />
                Mã QR
              </span>
            )}
          </div>
        )}

        {/* Top-right wishlist button */}
        <button
          type="button"
          onClick={() => toggleWishlist(product)}
          aria-label={saved ? `Bỏ yêu thích ${product.name}` : `Lưu yêu thích ${product.name}`}
          className={cn(
            'absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-surface)]/90 shadow-xs backdrop-blur-xs transition-all duration-150 hover:scale-105',
            saved
              ? 'text-[var(--accent-terracotta)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--accent-terracotta)]',
          )}
        >
          <Heart className={cn('h-4 w-4', saved && 'fill-current')} strokeWidth={1.75} />
        </button>

        {/* Soft hover action bar (desktop) */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 hidden translate-y-2 items-center gap-2 opacity-0 transition-all duration-200 ease-[var(--ease-calm)] group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 sm:flex">
          {isCustom ? (
            <Link
              href={requestForProduct(product.id)}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--brand-rattan)] px-3 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95"
            >
              Đặt theo kích thước
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => void addToCart(product.id)}
              disabled={soldOut}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--cta-bg)] px-3 text-xs font-semibold text-[var(--cta-fg)] shadow-sm transition-colors hover:bg-[var(--cta-hover)] disabled:bg-[var(--bg-hover)] disabled:text-[var(--text-muted)]"
            >
              {soldOut ? (
                'Hết hàng'
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  Thêm vào giỏ
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setQuickViewProduct(product)}
            aria-label={`Xem nhanh ${product.name}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-sm backdrop-blur-xs transition-colors hover:bg-[var(--brand-bamboo-soft)] hover:text-[var(--brand-bamboo)]"
          >
            <Eye className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Metadata body */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-sm text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1 truncate">
            {product.workshopVerified && (
              <BadgeCheck
                className="h-3.5 w-3.5 shrink-0 text-[var(--brand-bamboo)]"
                strokeWidth={1.8}
              />
            )}
            <span className="truncate">{product.workshopName}</span>
          </span>
          {plain ? (
            product.hasQrTrace && (
              <span className="inline-flex shrink-0 items-center gap-1 text-[var(--brand-bamboo)]">
                <QrCode className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Có mã QR
              </span>
            )
          ) : (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-[var(--text-secondary)]">
              <Star className="h-3.5 w-3.5 fill-[var(--rattan-honey)] text-[var(--rattan-honey)]" />
              {product.rating.toFixed(1)}
              <span className="text-[var(--text-muted)]">({product.reviewCount})</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setQuickViewProduct(product)}
          className="mt-1.5 line-clamp-2 text-left font-display text-base font-semibold leading-snug text-[var(--text-primary)] transition-colors hover:text-[var(--brand-bamboo)]"
        >
          {product.name}
        </button>

        {/* Price + mobile/compact add action */}
        <div className="mt-auto flex items-end justify-between gap-2 pt-3.5">
          <div>
            <p className="price-tabular text-lg font-bold text-[var(--text-primary)]">
              {formatVnd(product.price)}
            </p>
            {!plain && product.originalPrice && (
              <p className="price-tabular text-sm text-[var(--text-muted)] line-through">
                {formatVnd(product.originalPrice)}
              </p>
            )}
          </div>

          {isCustom ? (
            <button
              type="button"
              onClick={() => setQuickViewProduct(product)}
              className="inline-flex h-8 items-center rounded-full bg-[var(--brand-rattan-soft)] px-3 text-xs font-semibold text-[var(--brand-rattan)] transition-colors hover:bg-[var(--brand-rattan)] hover:text-white"
            >
              Xem mẫu
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void addToCart(product.id)}
              disabled={soldOut}
              aria-label={soldOut ? `${product.name} đã hết hàng` : `Thêm ${product.name} vào giỏ`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--brand-bamboo-soft)] text-[var(--brand-bamboo)] transition-colors hover:bg-[var(--brand-bamboo)] hover:text-white disabled:bg-[var(--bg-subtle)] disabled:text-[var(--text-muted)]"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
