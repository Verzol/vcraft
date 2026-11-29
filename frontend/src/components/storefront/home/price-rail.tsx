'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { ProductCard } from '@/components/storefront/product-card';
import { PRICE_PRESETS, STORE_PRODUCTS, type StoreProduct } from '@/lib/catalog-data';
import { cn } from '@/lib/cn';
import { tx } from './typography';

/** Products shown per price band; the fourth slot is the "see the whole band" tile. */
const PER_BAND = 3;

/** Cheapest first, but two cards never share a photo while another piece in the band has its own. */
function pickBand(products: StoreProduct[]) {
  const sorted = [...products].sort((a, b) => a.price - b.price);
  const images = new Set<string>();
  const picked: StoreProduct[] = [];
  for (const p of sorted) {
    if (picked.length < PER_BAND && !images.has(p.image)) {
      images.add(p.image);
      picked.push(p);
    }
  }
  for (const p of sorted) if (picked.length < PER_BAND && !picked.includes(p)) picked.push(p);
  return picked.sort((a, b) => a.price - b.price);
}

/** The catalog's own price presets, kept only when they hold ready pieces. */
const BANDS = PRICE_PRESETS.map((preset) => ({
  ...preset,
  products: pickBand(STORE_PRODUCTS.filter((p) => p.kind === 'READY' && p.price >= preset.min && p.price < preset.max)),
})).filter((band) => band.products.length > 0);

/**
 * Second product row on the home page: "Chọn theo tầm giá". Serves a different need than "Vừa rời xưởng"
 * (budget, gifts), uses real price data, and its tile opens the catalog with the same preset applied.
 * Phones: the cards scroll sideways so the row stays one row.
 */
export function PriceRail({ className }: { className?: string }) {
  const headingId = useId();
  const [bandId, setBandId] = useState<string>(BANDS[Math.min(1, BANDS.length - 1)]?.id ?? '');
  const band = BANDS.find((b) => b.id === bandId) ?? BANDS[0];
  if (!band) return null;

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h3 id={headingId} className={cn(tx('heading-5'), 'text-[var(--text-primary)]')}>
          Chọn theo tầm giá
        </h3>
        <div role="group" aria-labelledby={headingId} className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {BANDS.map((b) => {
            const on = b.id === band.id;
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={on}
                onClick={() => setBandId(b.id)}
                className={cn(
                  tx('button-sm'),
                  'min-h-10 shrink-0 rounded-full border px-4 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-bamboo)]',
                  on
                    ? 'border-[var(--brand-bamboo)] bg-[var(--brand-bamboo)] text-white'
                    : 'border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--brand-bamboo)] hover:text-[var(--brand-bamboo)]',
                )}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      </div>

      <ul
        aria-live="polite"
        className="-mx-4 mt-6 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4"
      >
        {band.products.map((product) => (
          <li key={product.id} className="w-[72vw] shrink-0 snap-start sm:w-auto [&>article]:h-full">
            <ProductCard product={product} plain />
          </li>
        ))}
        <li className="w-[56vw] shrink-0 snap-start sm:w-auto">
          <Link
            href={`/products?price=${band.id}`}
            className="group flex h-full min-h-[240px] flex-col justify-end gap-2 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-6 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-bamboo)]"
          >
            <span className={cn(tx('title-1'), 'text-[var(--text-primary)]')}>{band.label}</span>
            <span className={cn(tx('button-sm'), 'inline-flex items-center gap-1.5 text-[var(--brand-bamboo)]')}>
              Xem tất cả món trong tầm này
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </span>
          </Link>
        </li>
      </ul>
    </div>
  );
}
