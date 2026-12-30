'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

/** First, last, and the pages around the current one; `null` marks a gap. */
function pageItems(page: number, total: number): (number | null)[] {
  const shown = [...new Set([1, page - 1, page, page + 1, total])]
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  return shown.flatMap((n, i) => (i > 0 && n - shown[i - 1] > 1 ? [null, n] : [n]));
}

const cell =
  'inline-flex h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] border px-2 text-[15px] font-medium tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-40';
const idle =
  'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] enabled:hover:bg-[var(--bg-hover)]';

/** Numbered pages for storefront grids. Renders nothing when there is a single page. */
export function Pagination({
  page,
  totalPages,
  onPageChange,
  label,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** Accessible name, such as "Trang danh sách xưởng". */
  label: string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-center gap-1.5">
      <button
        type="button"
        className={cn(cell, idle)}
        aria-label="Trang trước"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </button>
      {pageItems(page, totalPages).map((n, i) =>
        n === null ? (
          <span key={`gap-${i}`} aria-hidden className="px-1 text-[var(--text-muted)]">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            aria-label={`Trang ${n}`}
            aria-current={n === page ? 'page' : undefined}
            className={cn(
              cell,
              n === page
                ? 'border-[var(--cta-bg)] bg-[var(--cta-bg)] text-[var(--cta-fg)]'
                : idle,
            )}
            onClick={() => n !== page && onPageChange(n)}
          >
            {n}
          </button>
        ),
      )}
      <button
        type="button"
        className={cn(cell, idle)}
        aria-label="Trang sau"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    </nav>
  );
}
