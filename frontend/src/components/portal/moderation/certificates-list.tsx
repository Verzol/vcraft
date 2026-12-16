'use client';

import { Award, BadgeCheck, ExternalLink, ImageOff, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { ERR_ALREADY_HANDLED, formatDateTime } from '@/lib/admin-applications';
import {
  listCertificates,
  VERIFICATION_LABEL,
  verifyCertificate,
  type CertificateItem,
  type Verification,
} from '@/lib/admin-moderation';
import { ApiError } from '@/lib/api-client';

const TABS: Verification[] = ['SELF_PROVIDED', 'VERIFIED'];

/**
 * UC-02 Alt-06: certificates workshops posted (UC-07). The admin opens one, looks at the images and
 * verifies it; if the workshop changed it meanwhile the API answers ERR-UC02-02 (AC-12).
 */
export function CertificatesList() {
  const { toast } = useToastStack();
  const [tab, setTab] = useState<Verification>('SELF_PROVIDED');
  const [data, setData] = useState<{
    items: CertificateItem[];
    counts: Partial<Record<Verification, number>>;
  } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<CertificateItem | null>(null);
  const [image, setImage] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listCertificates(tab)
      .then((d) => active && (setData(d), setError('')))
      .catch((err: unknown) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Không tải được danh sách.');
      });
    return () => {
      active = false;
    };
  }, [tab, attempt]);

  const verify = async () => {
    if (!open) return;
    setBusy(true);
    try {
      await verifyCertificate(open.id, open.version);
      toast({ type: 'success', title: `Đã xác minh "${open.title}"` });
    } catch (err) {
      toast({
        type: err instanceof ApiError && err.code === ERR_ALREADY_HANDLED ? 'warning' : 'error',
        title:
          err instanceof ApiError ? err.message : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
      });
    } finally {
      setBusy(false);
      setOpen(null);
      setAttempt((n) => n + 1);
    }
  };

  return (
    <div className="space-y-4">
      <SegmentedControl
        label="Nhãn chứng nhận"
        value={tab}
        onValueChange={(v) => setTab(v as Verification)}
        options={TABS.map((v) => ({
          value: v,
          label: VERIFICATION_LABEL[v],
          accessory:
            data?.counts[v] !== undefined ? (
              <span className="tabular-nums text-[var(--text-muted)]">{data.counts[v]}</span>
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
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <LoadingState size="inline" label="Đang tải chứng nhận..." className="py-14" />
        </div>
      ) : data.items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <EmptyState
            icon={<Award size={20} strokeWidth={1.5} />}
            title={VERIFICATION_LABEL[tab]}
            description={
              tab === 'SELF_PROVIDED'
                ? 'Không có chứng nhận nào đang chờ đối chiếu.'
                : 'Chưa xác minh chứng nhận nào.'
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {data.items.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => (setOpen(c), setImage(0))}
                className="flex w-full cursor-pointer flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] text-left transition-shadow hover:shadow-[var(--shadow-sm)]"
              >
                <Thumb certificate={c} />
                <span className="flex flex-col gap-1 p-4">
                  <span className="line-clamp-2 text-[14.5px] font-medium text-[var(--text-primary)]">
                    {c.title}
                  </span>
                  <span className="truncate text-[13px] text-[var(--text-secondary)]">
                    {c.shop.name}
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2 text-[12.5px] text-[var(--text-muted)]">
                    <span className="tabular-nums">
                      {c.verification === 'VERIFIED'
                        ? `Xác minh ${formatDateTime(c.verifiedAt)}`
                        : `Cập nhật ${formatDateTime(c.updatedAt)}`}
                    </span>
                    <Badge tone={c.verification === 'VERIFIED' ? 'success' : 'neutral'}>
                      {VERIFICATION_LABEL[c.verification]}
                    </Badge>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open !== null} onOpenChange={(next) => !next && !busy && setOpen(null)}>
        {open && (
          <DialogContent
            title={open.title}
            description={`${open.shop.name} · ${VERIFICATION_LABEL[open.verification]}`}
            className="!w-[min(880px,94vw)]"
          >
            <div className="flex flex-col gap-4 pt-1">
              {open.images.length > 0 ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element -- full-size certificate scan */}
                  <img
                    src={open.images[image].url}
                    alt={`${open.title}, ảnh ${image + 1}`}
                    className="max-h-[60vh] w-full rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] object-contain"
                  />
                  {open.images.length > 1 && (
                    <div className="flex gap-2">
                      {open.images.map((img, i) => (
                        <button
                          key={img.id}
                          type="button"
                          aria-label={`Ảnh ${i + 1}`}
                          onClick={() => setImage(i)}
                          className={`h-14 w-20 cursor-pointer overflow-hidden rounded-[var(--radius-sm)] border-2 ${i === image ? 'border-[var(--brand-bamboo)]' : 'border-transparent'}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- small preview */}
                          <img
                            src={img.thumbnailUrl ?? img.url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="flex items-center gap-2 text-[14px] text-[var(--text-muted)]">
                  <ImageOff size={16} strokeWidth={1.75} aria-hidden />
                  Chứng nhận này chưa có ảnh.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  href={`/shops/${open.shop.slug}`}
                  target="_blank"
                  className="inline-flex cursor-pointer items-center gap-1 text-[14px] font-medium text-[var(--brand-bamboo)] hover:underline"
                >
                  Xem gian hàng
                  <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
                </Link>
                {open.verification === 'SELF_PROVIDED' ? (
                  <div className="flex gap-2">
                    <Button variant="ghost" disabled={busy} onClick={() => setOpen(null)}>
                      Đóng
                    </Button>
                    <Button loading={busy} onClick={() => void verify()}>
                      <BadgeCheck size={16} strokeWidth={1.75} />
                      Xác minh
                    </Button>
                  </div>
                ) : (
                  <p className="text-[13.5px] text-[var(--text-secondary)]">
                    Xác minh bởi {open.verifier?.fullName ?? 'Ban quản lý'} lúc{' '}
                    {formatDateTime(open.verifiedAt)}
                  </p>
                )}
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function Thumb({ certificate }: { certificate: CertificateItem }) {
  const first = certificate.images[0];
  if (!first) {
    return (
      <span className="flex aspect-[10/7] w-full items-center justify-center bg-[var(--bg-subtle)] text-[var(--text-muted)]">
        <ImageOff size={22} strokeWidth={1.5} aria-hidden />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- certificate thumbnail from storage
    <img
      src={first.thumbnailUrl ?? first.url}
      alt=""
      className="aspect-[10/7] w-full bg-[var(--bg-subtle)] object-cover"
    />
  );
}
