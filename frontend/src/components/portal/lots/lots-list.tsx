'use client';

import { ChevronLeft, ChevronRight, Layers, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Select } from '@/components/arc/select/select';
import { LoadingState } from '@/components/layout/loading-state';
import { apiFetch } from '@/lib/api-client';
import { LotForm } from './lot-form';
import {
  dateText,
  LotBadge,
  lotSource,
  LotsError,
  lotsPath,
  panel,
  states,
  subtext,
  type LotsResult,
} from './lot-ui';

const all = { label: 'Tất cả', value: 'all' };
const stateOptions = [all, ...Object.entries(states).map(([value, label]) => ({ value, label }))];
const sourceOptions = [
  all,
  { value: 'PRODUCT', label: 'Sản phẩm' },
  { value: 'CUSTOM_ORDER', label: 'Đơn đặt riêng' },
];
const initial = { page: 1, source: 'all', state: 'all' };

export function LotsList() {
  const router = useRouter();
  const [filters, setFilters] = useState(initial);
  const [data, setData] = useState<LotsResult>();
  const [error, setError] = useState<unknown>();
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const filtered = filters.state !== 'all' || filters.source !== 'all';
  function reload(next = { ...filters }) {
    setLoading(true);
    setError(undefined);
    setFilters(next);
  }

  useEffect(() => {
    const ctrl = new AbortController();
    const { signal } = ctrl;
    const query = new URLSearchParams({ includeSources: 'true', page: String(filters.page) });
    if (filters.source !== 'all') query.set('source', filters.source);
    if (filters.state !== 'all') query.set('state', filters.state);
    apiFetch<LotsResult>(lotsPath + '?' + query, { signal, cache: 'no-store' })
      .then((result) => {
        if (!signal.aborted) setData(result);
      })
      .catch((cause) => {
        if (!signal.aborted) setError(cause);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [filters]);

  if (error) return <LotsError error={error} retry={() => reload()} />;
  const eligible = data && (data.sources.orders.length > 0 || data.sources.products.length > 0);
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
            Lô sản xuất
          </h1>
          {data && <Badge size="sm">{data.total}</Badge>}
        </div>
        <Button disabled={!eligible || loading} onClick={() => setCreating(true)}>
          <Plus size={16} /> Tạo lô
        </Button>
      </header>
      {data && !eligible && (
        <p className={subtext}>Chưa có sản phẩm hoặc đơn đặt riêng đang sản xuất để tạo lô.</p>
      )}
      <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <Select
          label="Nguồn lô"
          options={sourceOptions}
          value={filters.source}
          onValueChange={(source) => reload({ ...filters, page: 1, source })}
        />
        <Select
          label="Trạng thái"
          options={stateOptions}
          value={filters.state}
          onValueChange={(state) => reload({ ...filters, page: 1, state })}
        />
      </div>
      <div className={panel + ' overflow-hidden'} aria-busy={loading}>
        {!data ? (
          <LoadingState size="inline" label="Đang tải danh sách lô..." className="py-14" />
        ) : !data.items.length ? (
          <EmptyState
            icon={<Layers size={20} />}
            title={filtered ? 'Không có lô phù hợp' : 'Chưa có lô sản xuất'}
            description={
              filtered
                ? 'Thử chọn nguồn hoặc trạng thái khác.'
                : 'Lô sản xuất và mã QR của xưởng sẽ xuất hiện tại đây.'
            }
            action={
              filtered && (
                <Button variant="secondary" onClick={() => reload({ ...initial })}>
                  Xóa bộ lọc
                </Button>
              )
            }
          />
        ) : (
          <ul className={loading ? 'opacity-55' : undefined}>
            {data.items.map((lot) => (
              <li key={lot.id} className="border-b border-[var(--border)] last:border-b-0">
                <Link
                  href={lotsPath + '/' + lot.id}
                  className="grid min-w-0 items-center gap-3 px-4 py-4 transition-colors hover:bg-[var(--surface-muted)] focus-visible:outline-offset-[-3px] md:grid-cols-[minmax(0,1fr)_auto_auto] md:gap-6 md:px-5"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-xs text-[var(--text-secondary)]">
                      {lot.code}
                    </span>
                    <h2 className="mt-0.5 font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                      {lot.name}
                    </h2>
                    <p className={subtext + ' truncate'}>
                      {lot.product && 'Sản phẩm · '}
                      {lotSource(lot)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums md:block md:text-right">
                    <p>{lot.quantity.toLocaleString('vi-VN')} sản phẩm</p>
                    <p className={subtext}>Bắt đầu {dateText(lot.startDate)}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3 md:min-w-44">
                    <LotBadge state={lot.state} />
                    <ChevronRight size={16} aria-hidden="true" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {data && data.totalPages > 1 && (
          <nav
            aria-label="Phân trang lô"
            className="flex items-center justify-end gap-3 border-t border-[var(--border)] px-4 py-3 text-sm tabular-nums"
          >
            <span>
              Trang {data.page} / {data.totalPages}
            </span>
            <Button
              variant="secondary"
              aria-label="Trang trước"
              disabled={loading || data.page <= 1}
              onClick={() => reload({ ...filters, page: data.page - 1 })}
            >
              <ChevronLeft size={16} />
            </Button>
            <Button
              variant="secondary"
              aria-label="Trang sau"
              disabled={loading || data.page >= data.totalPages}
              onClick={() => reload({ ...filters, page: data.page + 1 })}
            >
              <ChevronRight size={16} />
            </Button>
          </nav>
        )}
      </div>
      {creating && data && (
        <LotForm
          sources={data.sources}
          onClose={() => setCreating(false)}
          onDenied={setError}
          onSaved={(id) => {
            setCreating(false);
            router.push(lotsPath + '/' + id);
          }}
        />
      )}
    </section>
  );
}
