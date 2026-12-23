'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { LoadingState } from '@/components/layout/loading-state';
import {
  JournalCorrections,
  JournalSteps,
  LotStateBadge,
  emptyJournalMessage,
  journalDay,
} from '../trace/production-journal';
import { heading, hint, linkStyle, panel, useBuyerData } from './buyer-ui';
import { selectedJournalLot, type OrderJournalLot } from './order-journal-model';

export function JournalDenied() {
  return (
    <EmptyState
      title="Bạn không có quyền xem nhật ký của đơn này."
      description="ERR-UC24-01"
      action={
        <Link href="/" className={linkStyle}>
          Về trang chủ
        </Link>
      }
    />
  );
}

export function OrderJournal({ orderId }: { orderId: string }) {
  const { data, loading, error, reload } = useBuyerData<{ lots: OrderJournalLot[] }>(
    '/custom-orders/' + orderId + '/lots',
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const chosen = data && selectedJournalLot(data.lots, selectedId);
  if (error?.status === 403) return <JournalDenied />;
  return (
    <section className={panel + ' space-y-4'} aria-labelledby="order-journal-heading">
      <h2 id="order-journal-heading" className={heading}>
        Nhật ký sản xuất
      </h2>
      {loading ? (
        <LoadingState size="inline" label="Đang tải nhật ký sản xuất" />
      ) : error || !data ? (
        <div className="space-y-3">
          <Alert tone="danger" title="Chưa tải được nhật ký sản xuất. Vui lòng thử lại.">
            ERR-UC24-02
          </Alert>
          <Button type="button" variant="secondary" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : !chosen ? (
        <p className={hint}>{emptyJournalMessage}</p>
      ) : (
        <>
          <p className={hint}>Chọn một lô để xem các mốc sản xuất.</p>
          <ul aria-label="Danh sách lô" className="grid gap-3 sm:grid-cols-2">
            {data.lots.map((lot) => (
              <li key={lot.id}>
                <button
                  type="button"
                  aria-pressed={lot.id === chosen.id}
                  aria-controls="lot-timeline"
                  onClick={() => setSelectedId(lot.id)}
                  className="h-full min-h-11 w-full cursor-pointer rounded-[var(--radius-md)] border border-[var(--border)] p-4 text-left hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-bamboo)] aria-pressed:border-[var(--brand-bamboo)] aria-pressed:bg-[var(--bg-subtle)]"
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{lot.name}</span>
                    <LotStateBadge state={lot.state} />
                  </span>
                  <span className={'mt-2 block ' + hint}>
                    Phân loại: {lot.categoryName} · Số lượng: {lot.quantity.toLocaleString('vi-VN')}
                  </span>
                  <span className={'block ' + hint}>
                    Ngày bắt đầu:{' '}
                    <time dateTime={lot.startDate}>
                      {journalDay.format(new Date(lot.startDate))}
                    </time>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <section
            id="lot-timeline"
            key={chosen.id}
            aria-labelledby="lot-timeline-heading"
            className="max-w-[720px] space-y-5 border-t border-[var(--border)] pt-5"
          >
            <h3 id="lot-timeline-heading" className="font-display text-lg font-semibold">
              Nhật ký lô: {chosen.name}
            </h3>
            <JournalSteps steps={chosen.steps} nested />
            <JournalCorrections corrections={chosen.corrections} nested />
          </section>
        </>
      )}
    </section>
  );
}
