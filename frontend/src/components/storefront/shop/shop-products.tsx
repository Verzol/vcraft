'use client';

import { ImageOff, Package, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { LoadingState } from '@/components/layout/loading-state';
import { Pagination } from '@/components/storefront/pagination';
import { formatVnd } from '@/lib/catalog-data';
import { listShopProducts, pageParam, type Page, type ShopProduct } from '@/lib/shops';
import { useUrlQuery } from '@/lib/use-url-query';

export const SHOP_PRODUCTS_ID = 'san-pham';

/** UC-08 step 4: listed products, 12 per page; only this block changes with the page (BR-13). */
export function ShopProducts({ slug }: { slug: string }) {
  const { params, setQuery } = useUrlQuery();
  const page = pageParam(params.get('page'));
  const [data, setData] = useState<Page<ShopProduct> | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const section = useRef<HTMLElement>(null);
  const key = `${slug}|${page}|${attempt}`;
  const loading = loadedKey !== key;

  useEffect(() => {
    const request = new AbortController();
    listShopProducts(slug, page, request.signal)
      .then((next) => {
        setData(next);
        setFailed(false);
        setLoadedKey(key);
      })
      .catch(() => {
        if (request.signal.aborted) return;
        setFailed(true);
        setLoadedKey(key);
      });
    return () => request.abort();
  }, [slug, page, key]);

  const lastPage = data && !loading && !failed && page > data.totalPages ? data.totalPages : null;
  useEffect(() => {
    if (lastPage) setQuery({ page: lastPage > 1 ? String(lastPage) : null }, { replace: true });
  });

  const goTo = (next: number) => {
    setQuery({ page: next > 1 ? String(next) : null });
    section.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <section
      ref={section}
      id={SHOP_PRODUCTS_ID}
      aria-labelledby="shop-products-title"
      aria-busy={loading}
      className="flex scroll-mt-24 flex-col gap-5"
    >
      <h2
        id="shop-products-title"
        className="font-display text-[22px] font-semibold text-[var(--text-primary)]"
      >
        Sản phẩm của xưởng
        {data && data.total > 0 && (
          <span className="ml-2 text-[16px] font-medium text-[var(--text-muted)]">
            ({data.total})
          </span>
        )}
      </h2>
      {failed && (
        <Alert tone="danger" title="Không tải được sản phẩm. Vui lòng thử lại.">
          <Button
            variant="secondary"
            size="sm"
            className="mt-2"
            loading={loading}
            onClick={() => setAttempt((n) => n + 1)}
          >
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden />
            Thử lại
          </Button>
        </Alert>
      )}
      {!data ? (
        !failed && <LoadingState size="inline" label="Đang tải sản phẩm..." />
      ) : data.total === 0 ? (
        <EmptyState
          icon={<Package size={20} strokeWidth={1.5} />}
          title="Xưởng chưa có sản phẩm"
          description="Sản phẩm sẽ hiện ở đây khi xưởng đăng bán."
        />
      ) : (
        <>
          <ul
            className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-5 lg:grid-cols-3 xl:grid-cols-4 ${loading ? 'opacity-55' : ''}`}
          >
            {data.items.map((p) => (
              <ProductTile key={p.id} product={p} />
            ))}
          </ul>
          <Pagination
            label="Trang sản phẩm của xưởng"
            page={data.page}
            totalPages={data.totalPages}
            onPageChange={goTo}
          />
        </>
      )}
    </section>
  );
}

function ProductTile({ product }: { product: ShopProduct }) {
  const custom = product.kind === 'CUSTOM_ONLY';
  return (
    <li>
      <Link
        href={`/products/${encodeURIComponent(product.slug)}`}
        // UC-11 owns this page; prefetching every tile would only add requests.
        prefetch={false}
        className="flex h-full flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] transition-shadow hover:shadow-[var(--shadow-md)]"
      >
        <span className="flex aspect-square items-center justify-center bg-[var(--bg-subtle)] text-[var(--text-muted)]">
          {product.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- served by the object store
            <img
              src={product.image.thumbnailUrl ?? product.image.url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageOff className="h-6 w-6" strokeWidth={1.5} aria-hidden />
          )}
        </span>
        <span className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
          <span className="line-clamp-2 text-[15px] font-medium leading-snug text-[var(--text-primary)]">
            {product.name}
          </span>
          <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="price-tabular text-[16px] font-semibold text-[var(--text-primary)]">
              {custom || product.price === null ? 'Đặt làm riêng' : formatVnd(product.price)}
            </span>
            {!custom && product.availableQty <= 0 && (
              <span className="text-[13px] text-[var(--text-muted)]">Hết hàng</span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}
