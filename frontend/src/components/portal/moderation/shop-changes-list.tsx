'use client';

import { ChevronRight, RefreshCw, Store } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { LoadingState } from '@/components/layout/loading-state';
import { formatDateTime } from '@/lib/admin-applications';
import {
  CHANGE_KIND_LABEL,
  CHANGE_STATUS_LABEL,
  listShopChanges,
  shopChangeHref,
  type ChangeStatus,
  type ShopChangeItem,
} from '@/lib/admin-moderation';
import { ApiError } from '@/lib/api-client';

const TABS: ChangeStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];
const EMPTY: Record<ChangeStatus, string> = {
  PENDING: 'Không có yêu cầu đổi thông tin nào đang chờ duyệt.',
  APPROVED: 'Chưa duyệt yêu cầu nào.',
  REJECTED: 'Chưa từ chối yêu cầu nào.',
};

/** UC-02 Alt-05 step 1: workshop name and address change requests, pending ones oldest first. */
export function ShopChangesList() {
  const [status, setStatus] = useState<ChangeStatus>('PENDING');
  const [data, setData] = useState<{
    items: ShopChangeItem[];
    counts: Partial<Record<ChangeStatus, number>>;
  } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    listShopChanges(status)
      .then((d) => active && (setData(d), setError('')))
      .catch((err: unknown) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Không tải được danh sách.');
      });
    return () => {
      active = false;
    };
  }, [status, attempt]);

  return (
    <div className="space-y-4">
      <SegmentedControl
        label="Trạng thái yêu cầu"
        value={status}
        onValueChange={(v) => setStatus(v as ChangeStatus)}
        options={TABS.map((s) => ({
          value: s,
          label: CHANGE_STATUS_LABEL[s],
          accessory:
            data?.counts[s] !== undefined ? (
              <span className="tabular-nums text-[var(--text-muted)]">{data.counts[s]}</span>
            ) : undefined,
        }))}
      />
      {error ? (
        <Alert tone="danger" title={error}>
          <Button
            variant="secondary"
            size="sm"
            className="mt-2"
            onClick={() => setAttempt((n) => n + 1)}
          >
            <RefreshCw size={14} strokeWidth={1.75} />
            Thử lại
          </Button>
        </Alert>
      ) : !data ? (
        <Surface>
          <LoadingState size="inline" label="Đang tải yêu cầu..." className="py-14" />
        </Surface>
      ) : data.items.length === 0 ? (
        <Surface>
          <EmptyState
            icon={<Store size={20} strokeWidth={1.5} />}
            title={CHANGE_STATUS_LABEL[status]}
            description={EMPTY[status]}
          />
        </Surface>
      ) : (
        <Surface>
          <div className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.2fr)_160px_16px] gap-x-5 border-b border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)] md:grid">
            <span>Xưởng</span>
            <span>Thay đổi</span>
            <span>Chủ xưởng</span>
            <span>{status === 'PENDING' ? 'Ngày gửi' : 'Ngày xử lý'}</span>
            <span />
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {data.items.map((c) => (
              <li key={c.id}>
                <Link
                  href={shopChangeHref(c.id)}
                  className="grid cursor-pointer gap-x-5 gap-y-1.5 px-5 py-3 text-[14px] transition-colors hover:bg-[var(--bg-subtle)]/50 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.2fr)_160px_16px] md:items-center"
                >
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {c.shop.name}
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    {c.kinds.map((k) => (
                      <Badge key={k} tone="info">
                        {CHANGE_KIND_LABEL[k]}
                      </Badge>
                    ))}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[var(--text-primary)]">
                      {c.owner.fullName}
                    </span>
                    <span className="block truncate text-[13px] text-[var(--text-muted)]">
                      {c.owner.email}
                    </span>
                  </span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {formatDateTime(status === 'PENDING' ? c.createdAt : c.decidedAt)}
                  </span>
                  <ChevronRight
                    size={16}
                    strokeWidth={1.75}
                    aria-hidden
                    className="hidden text-[var(--text-muted)] md:block"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Surface>
      )}
    </div>
  );
}

function Surface({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
      {children}
    </div>
  );
}
