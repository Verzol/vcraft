'use client';

import { ArrowRight, Search, Sparkles, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatVnd, normalizeVietnamese, STORE_CATEGORIES, STORE_PRODUCTS } from '@/lib/catalog-data';

const POPULAR_TERMS = ['Đèn mây', 'Khay trà', 'Giỏ cói', 'Đặt làm riêng'];

export function HeaderSearch() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    const q = normalizeVietnamese(query);
    if (!q) return [];
    return STORE_PRODUCTS.filter((p) => {
      const hay = normalizeVietnamese(`${p.name} ${p.categoryName} ${p.workshopName} ${p.material}`);
      return hay.includes(q);
    }).slice(0, 5);
  }, [query]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    setOpen(false);
    router.push(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
  }

  return (
    <div ref={containerRef} className="relative hidden w-56 md:block xl:w-60 2xl:w-72">
      <form onSubmit={handleSubmit} role="search" className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]"
          strokeWidth={1.6}
        />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder="Tìm đèn mây, khay trà, xưởng..."
          aria-label="Tìm kiếm sản phẩm mây tre"
          className="h-10 w-full rounded-full bg-[var(--bg-subtle)] pl-10 pr-8 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all duration-150 focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-bamboo)]/30 focus:shadow-[var(--shadow-sm)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Xóa từ khóa"
            className="absolute right-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </form>

      {open && (
        <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[340px] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-md)]">
          {!query.trim() ? (
            <div className="space-y-3">
              <div>
                <p className="flex items-center gap-1.5 px-1.5 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--brand-rattan)]" />
                  Tìm kiếm phổ biến
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {POPULAR_TERMS.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setQuery(term);
                        setOpen(false);
                        router.push(`/products?q=${encodeURIComponent(term)}`);
                      }}
                      className="rounded-full bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--brand-bamboo-soft)] hover:text-[var(--brand-bamboo)]"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
              <div className="border-t border-[var(--border-subtle)] pt-2.5">
                <p className="px-1.5 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Danh mục nổi bật
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  {STORE_CATEGORIES.slice(0, 4).map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/products?category=${cat.slug}`}
                      onClick={() => setOpen(false)}
                      className="rounded-[var(--radius-xs)] px-2.5 py-2 text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--brand-bamboo)]"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ) : results.length > 0 ? (
            <div>
              <p className="px-2 pb-1.5 text-[11.5px] font-medium text-[var(--text-muted)]">
                Gợi ý phù hợp ({results.length})
              </p>
              <ul className="divide-y divide-[var(--border-subtle)]">
                {results.map((product) => (
                  <li key={product.id}>
                    <Link
                      href={`/products?q=${encodeURIComponent(product.name)}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-3 rounded-[var(--radius-sm)] p-2 transition-colors hover:bg-[var(--bg-subtle)]"
                    >
                      <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--bg-subtle)]">
                        <Image
                          src={product.image}
                          alt={product.name}
                          fill
                          sizes="44px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                          {product.name}
                        </p>
                        <p className="truncate text-[12px] text-[var(--text-muted)]">
                          {product.workshopName}
                        </p>
                      </div>
                      <span className="price-tabular shrink-0 text-[13px] font-semibold text-[var(--brand-bamboo)]">
                        {formatVnd(product.price)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push(`/products?q=${encodeURIComponent(query.trim())}`);
                }}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--brand-bamboo-soft)] py-2 text-xs font-medium text-[var(--brand-bamboo)] transition-colors hover:bg-[var(--brand-bamboo)] hover:text-white"
              >
                Xem tất cả kết quả cho &ldquo;{query.trim()}&rdquo;
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="py-5 text-center text-sm text-[var(--text-muted)]">
              Chưa tìm thấy sản phẩm khớp với &ldquo;{query.trim()}&rdquo;.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
