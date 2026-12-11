'use client';

import { ChevronLeft, ChevronRight, FileCheck2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { LoadingState } from '@/components/layout/loading-state';
import {
  formatDateTime,
  listApplications,
  STATUS_LABEL,
  type ApplicationList,
  type ReviewStatus,
} from '@/lib/admin-applications';
import { ApiError } from '@/lib/api-client';
import { buildAreaUrl } from '@/lib/area-url';

const TABS: ReviewStatus[] = ['PENDING', 'NEEDS_REVISION', 'APPROVED', 'REJECTED'];

const EMPTY: Record<ReviewStatus, string> = {
  PENDING: 'Không có hồ sơ nào đang chờ duyệt.',
  NEEDS_REVISION: 'Không có hồ sơ nào đang chờ người nộp chỉnh sửa.',
  APPROVED: 'Chưa duyệt hồ sơ nào.',
  REJECTED: 'Chưa từ chối hồ sơ nào.',
};

export const detailHref = (id: string) => buildAreaUrl('ADMIN', `/moderation/applications/${id}`);

/** UC-02 step 1: seller applications by status; pending ones oldest first with a "Gửi lại" mark. */
export function ApplicationsList() {
  const [status, setStatus] = useState<ReviewStatus>('PENDING');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ApplicationList | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (s: ReviewStatus, p: number) => {
    setLoading(true);
    setError('');
    try {
      setData(await listApplications(s, p));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được danh sách hồ sơ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    listApplications(status, page)
      .then((d) => active && (setData(d), setError('')))
      .catch((err: unknown) => {
        if (active)
          setError(err instanceof ApiError ? err.message : 'Không tải được danh sách hồ sơ.');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [status, page]);

  const decided = status !== 'PENDING';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
          Duyệt hồ sơ xưởng
        </h1>
        <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
          Đối chiếu minh chứng hộ làng nghề rồi duyệt hoặc từ chối hồ sơ bán hàng.
        </p>
      </div>

      <SegmentedControl
        label="Trạng thái hồ sơ"
        value={status}
        onValueChange={(v) => {
          setLoading(true);
          setStatus(v as ReviewStatus);
          setPage(1);
        }}
        options={TABS.map((s) => ({
          value: s,
          label: STATUS_LABEL[s],
          accessory:
            data?.counts[s] !== undefined ? (
              <span className="tabular-nums text-[var(--text-muted)]">{data.counts[s]}</span>
            ) : undefined,
        }))}
      />

      {error ? (
        <Alert tone="danger" title="Không tải được danh sách">
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={() => void load(status, page)}>
              <RefreshCw size={14} strokeWidth={1.75} />
              Thử lại
            </Button>
          </div>
        </Alert>
      ) : !data ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <LoadingState size="inline" label="Đang tải hồ sơ..." className="py-14" />
        </div>
      ) : data.items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <EmptyState
            icon={<FileCheck2 size={20} strokeWidth={1.5} />}
            title={STATUS_LABEL[status]}
            description={EMPTY[status]}
          />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <table
            aria-busy={loading || undefined}
            className={`w-full min-w-[720px] border-separate border-spacing-0 text-left text-[14px] transition-opacity ${loading ? 'opacity-55' : ''}`}
          >
            <thead>
              <tr className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                {['Tên xưởng', 'Người nộp', 'Ngày gửi', decided ? 'Ngày xử lý' : 'Lần gửi', ''].map(
                  (h) => (
                    <th
                      key={h}
                      className="border-b border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-2.5"
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {data.items.map((a, i) => {
                const border =
                  i === data.items.length - 1 ? '' : 'border-b border-[var(--border-subtle)]';
                return (
                  <tr key={a.id} className="transition-colors hover:bg-[var(--bg-subtle)]/50">
                    <td className={`px-4 py-3 font-medium text-[var(--text-primary)] ${border}`}>
                      <Link href={detailHref(a.id)} className="cursor-pointer hover:underline">
                        {a.shopName}
                      </Link>
                    </td>
                    <td className={`px-4 py-3 ${border}`}>
                      <p className="text-[var(--text-primary)]">{a.applicant.fullName}</p>
                      <p className="text-[13px] text-[var(--text-muted)]">{a.applicant.email}</p>
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 tabular-nums text-[var(--text-secondary)] ${border}`}
                    >
                      {formatDateTime(a.submittedAt)}
                    </td>
                    <td className={`whitespace-nowrap px-4 py-3 ${border}`}>
                      {decided ? (
                        <span className="tabular-nums text-[var(--text-secondary)]">
                          {formatDateTime(a.decidedAt)}
                        </span>
                      ) : a.isResubmission ? (
                        <Badge tone="warning" size="sm">
                          Gửi lại · lần {a.revision}
                        </Badge>
                      ) : (
                        <span className="text-[var(--text-secondary)]">Lần đầu</span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right ${border}`}>
                      <Link
                        href={detailHref(a.id)}
                        className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--brand-bamboo)] hover:underline"
                      >
                        {status === 'PENDING' ? 'Xem và duyệt' : 'Xem'}
                        <ChevronRight size={15} strokeWidth={1.75} aria-hidden />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.totalPages > 1 && (
            <nav
              aria-label="Phân trang hồ sơ"
              className="flex items-center justify-between border-t border-[var(--border)] px-4 py-2 text-[13px] text-[var(--text-muted)]"
            >
              <span>
                Trang <strong className="font-medium text-[var(--text-primary)]">{page}</strong> /{' '}
                {data.totalPages}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Trang trước"
                  disabled={page <= 1 || loading}
                  onClick={() => (setLoading(true), setPage((p) => p - 1))}
                >
                  <ChevronLeft size={15} strokeWidth={1.75} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Trang sau"
                  disabled={page >= data.totalPages || loading}
                  onClick={() => (setLoading(true), setPage((p) => p + 1))}
                >
                  <ChevronRight size={15} strokeWidth={1.75} />
                </Button>
              </div>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
