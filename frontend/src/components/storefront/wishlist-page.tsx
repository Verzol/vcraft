'use client';

import { ArrowRight, Heart } from 'lucide-react';
import Link from 'next/link';
import { useStorefront } from '@/components/providers/storefront-provider';
import { ProductCard } from './product-card';

/**
 * Saved products as the same cards as the catalog, so price, stock, quick view and "Thêm vào giỏ"
 * work the same everywhere. Wishlist is outside MVP1 (BRD 02): kept in this browser only.
 */
export function WishlistPage() {
  const { cartReady, wishlistProducts } = useStorefront();
  const count = wishlistProducts.length;

  return (
    <div className="mx-auto max-w-[var(--page-max)] px-4 pb-8 pt-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold">
            Yêu thích
            {cartReady && count > 0 && <span className="ml-2 text-[18px] font-medium text-[var(--text-muted)]">({count} sản phẩm)</span>}
          </h1>
          <p className="mt-1 text-[14px] text-[var(--text-secondary)]">Danh sách lưu trên trình duyệt này, mới lưu ở trước.</p>
        </div>
        {count > 0 && (
          <Link href="/products" className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--brand-bamboo)] hover:underline">
            Xem thêm sản phẩm
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      <div className="mt-6">
        {!cartReady ? (
          <div aria-label="Đang tải" className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-80 animate-pulse rounded-[var(--radius-md)] bg-[var(--bg-subtle)]" />
            ))}
          </div>
        ) : count === 0 ? (
          <div className="flex flex-col items-center rounded-[var(--radius-lg)] bg-[var(--bg-surface)] px-6 py-16 text-center ring-1 ring-[var(--border-subtle)]">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--accent-terracotta)]">
              <Heart className="h-6 w-6" strokeWidth={1.5} />
            </span>
            <h2 className="mt-4 font-display text-[18px] font-semibold">Chưa lưu sản phẩm nào</h2>
            <p className="mt-1.5 max-w-[360px] text-[14.5px] text-[var(--text-secondary)]">
              Bấm hình trái tim trên sản phẩm để lưu lại xem sau.
            </p>
            <Link
              href="/products"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 text-[14.5px] font-medium text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
            >
              Xem sản phẩm
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {wishlistProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
