'use client';

import { RefreshCw, Store } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import ChipGroup from '@/components/arc/chip-group/chip-group';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { SearchField } from '@/components/arc/search-field/search-field';
import { Switch } from '@/components/arc/switch/switch';
import { LoadingState } from '@/components/layout/loading-state';
import { Pagination } from '@/components/storefront/pagination';
import {
  listCategories,
  listShops,
  pageParam,
  SHOP_SEARCH_MAX,
  shopHref,
  SHOPS_LOAD_ERROR,
  type Page,
  type ShopSummary,
} from '@/lib/shops';
import { useUrlQuery } from '@/lib/use-url-query';

const SEARCH_DELAY_MS = 300;

/** UC-08 steps 1-3: search and filters update the list through the API, never a page reload (BR-9). */
export function ShopDirectory() {
  const { params, setQuery } = useUrlQuery();
  const q = (params.get('q') ?? '').trim().slice(0, SHOP_SEARCH_MAX);
  const categoryId = params.get('category') ?? '';
  const visiting = params.get('visiting') === '1';
  const page = pageParam(params.get('page'));

  const [text, setText] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [data, setData] = useState<Page<ShopSummary> | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const typing = useRef<number | undefined>(undefined);
  const results = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([q, categoryId, visiting, page, attempt]);
  const loading = loadedKey !== key;

  // Back, Forward or a link changed the keyword: show it in the box, unless it is what was typed.
  if (q !== syncedQ) {
    setSyncedQ(q);
    if (text.trim() !== q) setText(q);
  }

  useEffect(() => () => window.clearTimeout(typing.current), []);

  useEffect(() => {
    const request = new AbortController();
    listCategories(request.signal)
      .then(setCategories)
      .catch(() => undefined); // The list still works without this filter; Thử lại loads it again.
    return () => request.abort();
  }, [attempt]);

  useEffect(() => {
    const request = new AbortController();
    listShops({ q, categoryId, visiting, page }, request.signal)
      .then((next) => {
        setData(next);
        setFailed(false);
        setLoadedKey(key);
      })
      .catch(() => {
        if (request.signal.aborted) return;
        // Alt-03: keep the shops and filters already on screen.
        setFailed(true);
        setLoadedKey(key);
      });
    return () => request.abort();
  }, [q, categoryId, visiting, page, key]);

  // Shops closed or were filtered out since the link was made: go to the last page that exists.
  const lastPage = data && !loading && !failed && page > data.totalPages ? data.totalPages : null;
  useEffect(() => {
    if (lastPage) setQuery({ page: lastPage > 1 ? String(lastPage) : null }, { replace: true });
  });

  const search = (value: string) => {
    setText(value);
    window.clearTimeout(typing.current);
    typing.current = window.setTimeout(
      () => setQuery({ q: value.trim(), page: null }, { replace: true }),
      SEARCH_DELAY_MS,
    );
  };
  const clear = () => {
    window.clearTimeout(typing.current);
    setText('');
    setQuery({ q: null, category: null, visiting: null, page: null });
  };
  const goTo = (next: number) => {
    setQuery({ page: next > 1 ? String(next) : null });
    results.current?.scrollIntoView({ block: 'start' });
  };
  const filtered = q !== '' || categoryId !== '' || visiting;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-[420px]">
            <SearchField
              label="Tên xưởng"
              placeholder="Ví dụ: đèn mây"
              value={text}
              maxLength={SHOP_SEARCH_MAX}
              onValueChange={search}
            />
          </div>
          <Switch
            label="Đang đón khách"
            checked={visiting}
            onCheckedChange={(on) => setQuery({ visiting: on ? '1' : null, page: null })}
          />
        </div>
        {categories.length > 0 && (
          <ChipGroup
            label="Lọc theo phân loại sản phẩm"
            options={[
              { value: '', label: 'Tất cả' },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
            ]}
            value={[categoryId]}
            onValueChange={(v) => setQuery({ category: v[0] ?? null, page: null })}
            multiple={false}
          />
        )}
      </div>

      <div ref={results} className="flex scroll-mt-24 flex-col gap-5" aria-busy={loading}>
        {failed && (
          <Alert tone="danger" title={SHOPS_LOAD_ERROR}>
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
          !failed && <LoadingState label="Đang tải danh sách xưởng..." />
        ) : data.total === 0 ? (
          <EmptyState
            icon={<Store size={20} strokeWidth={1.5} />}
            title={filtered ? 'Không tìm thấy xưởng phù hợp' : 'Chưa có xưởng nào mở gian hàng'}
            description={
              filtered
                ? 'Thử tên khác hoặc bỏ bớt bộ lọc.'
                : 'Các xưởng sẽ hiện ở đây khi mở gian hàng.'
            }
            action={
              filtered ? (
                <Button variant="secondary" onClick={clear}>
                  Xóa bộ lọc
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <p role="status" className="text-[14px] text-[var(--text-secondary)]">
              {data.total} xưởng
            </p>
            <ul
              className={`grid gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${loading ? 'opacity-55' : ''}`}
            >
              {data.items.map((shop) => (
                <ShopCard key={shop.id} shop={shop} />
              ))}
            </ul>
            <Pagination
              label="Trang danh sách xưởng"
              page={data.page}
              totalPages={data.totalPages}
              onPageChange={goTo}
            />
          </>
        )}
      </div>
    </div>
  );
}

/** BR-14: a large photo and the opening of the story. BR-10: no categories on the card. */
function ShopCard({ shop }: { shop: ShopSummary }) {
  return (
    <li>
      <Link
        href={shopHref(shop.slug)}
        className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] transition-shadow hover:shadow-[var(--shadow-md)]"
      >
        <span className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-[var(--brand-rattan-soft)] text-[var(--brand-rattan)]">
          {shop.cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- served by the object store
            <img
              src={shop.cover.thumbnailUrl ?? shop.cover.url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 ease-[var(--ease-calm)] group-hover:scale-[1.03] motion-reduce:transition-none"
            />
          ) : (
            <Store className="h-12 w-12" strokeWidth={1.25} aria-hidden />
          )}
        </span>
        <span className="flex flex-1 flex-col items-start gap-2.5 p-5">
          <span className="font-display text-[20px] font-semibold leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]">
            {shop.name}
          </span>
          {shop.summary && (
            <span className="line-clamp-3 text-[15px] leading-relaxed text-[var(--text-secondary)] [overflow-wrap:anywhere]">
              {shop.summary}
            </span>
          )}
          {(shop.isVisitingOpen || shop.status === 'PAUSED') && (
            <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
              {shop.isVisitingOpen && (
                <Badge tone="success" size="sm" dot>
                  Đang đón khách
                </Badge>
              )}
              {shop.status === 'PAUSED' && (
                <Badge tone="warning" size="sm">
                  Tạm ngừng nhận đơn
                </Badge>
              )}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
