'use client';

import { ArrowLeft, Check, ExternalLink, MapPin, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { MapPinPreview } from '@/components/map/map-pin-preview';
import {
  ERR_ALREADY_HANDLED,
  ERR_INVALID_REASON,
  formatDateTime,
  REASON_MAX,
  REASON_MIN,
} from '@/lib/admin-applications';
import {
  CHANGE_KIND_LABEL,
  CHANGE_STATUS_LABEL,
  decideShopChange,
  getShopChange,
  mapsHref,
  moderationHref,
  type ShopChangeDetail,
  type ShopFields,
} from '@/lib/admin-moderation';
import { ApiError } from '@/lib/api-client';

const STATUS_TONE = { PENDING: 'info', APPROVED: 'success', REJECTED: 'danger' } as const;

/**
 * UC-02 Alt-05: the current and proposed name, address and pin side by side, then Duyệt or Từ chối.
 * While pending, the shop page and the map still show the current values (BR-2).
 */
export function ShopChangeReview({ id }: { id: string }) {
  const { toast } = useToastStack();
  const [change, setChange] = useState<ShopChangeDetail | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<'APPROVE' | 'REJECT' | null>(null);

  const load = useCallback(async () => {
    try {
      setChange(await getShopChange(id));
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được yêu cầu.');
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    getShopChange(id)
      .then((c) => active && setChange(c))
      .catch((err: unknown) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Không tải được yêu cầu.');
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Alert tone="danger" title={error} />
      </div>
    );
  }
  if (!change) return <LoadingState size="section" label="Đang tải yêu cầu..." />;

  const isPending = change.status === 'PENDING';
  const rows: { label: string; key: 'name' | 'address' | 'pin' }[] = [
    { label: 'Tên xưởng', key: 'name' },
    { label: 'Địa chỉ', key: 'address' },
    { label: 'Ghim bản đồ', key: 'pin' },
  ];
  const changed = (key: 'name' | 'address' | 'pin') =>
    key === 'pin' ? change.proposed.latitude !== null : change.proposed[key] !== null;

  return (
    <div className="space-y-5">
      <BackLink />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[26px] font-semibold tracking-tight text-[var(--text-primary)]">
          {change.shop.name}
        </h1>
        <Badge tone={STATUS_TONE[change.status]} dot>
          {CHANGE_STATUS_LABEL[change.status]}
        </Badge>
        {change.kinds.map((k) => (
          <Badge key={k} tone="info">
            Đổi {CHANGE_KIND_LABEL[k].toLowerCase()}
          </Badge>
        ))}
      </div>
      <p className="text-[14px] text-[var(--text-secondary)]">
        {change.owner.fullName} · {change.owner.email} · gửi lúc {formatDateTime(change.createdAt)}
      </p>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <div className="grid grid-cols-[140px_minmax(0,1fr)_minmax(0,1fr)] border-b border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            <span />
            <span>Hiện tại</span>
            <span>Đề nghị</span>
          </div>
          {rows.map((r) => (
            <div
              key={r.key}
              className="grid grid-cols-[140px_minmax(0,1fr)_minmax(0,1fr)] gap-x-4 border-b border-[var(--border-subtle)] px-5 py-3.5 text-[14.5px] last:border-0"
            >
              <span className="text-[var(--text-muted)]">{r.label}</span>
              <Value fields={change.current} field={r.key} />
              {changed(r.key) ? (
                <div className="rounded-[var(--radius-sm)] bg-[var(--status-warning-bg)] px-2 py-1 -mx-2 -my-1">
                  <Value fields={change.proposed} field={r.key} strong />
                </div>
              ) : (
                <span className="text-[var(--text-muted)]">Giữ nguyên</span>
              )}
            </div>
          ))}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-[15.5px] font-semibold">Quyết định</h2>
            {isPending ? (
              <div className="mt-3 flex flex-col gap-2.5">
                <p className="text-[14px] text-[var(--text-secondary)]">
                  Trong lúc chờ, gian hàng và bản đồ vẫn hiện thông tin cũ.
                </p>
                <Button onClick={() => setPending('APPROVE')}>
                  <Check size={16} strokeWidth={2} />
                  Duyệt
                </Button>
                <Button variant="ghost" onClick={() => setPending('REJECT')}>
                  <X size={16} strokeWidth={1.75} />
                  Từ chối
                </Button>
              </div>
            ) : (
              <div className="mt-3 space-y-1.5 text-[14px]">
                <p className="text-[var(--text-primary)]">
                  {CHANGE_STATUS_LABEL[change.status]}
                  {change.reviewer && ` bởi ${change.reviewer.fullName}`} lúc{' '}
                  {formatDateTime(change.decidedAt)}.
                </p>
                {change.reason && (
                  <p className="text-[var(--text-secondary)]">Lý do: {change.reason}</p>
                )}
              </div>
            )}
          </div>
          {change.history.length > 0 && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
              <h2 className="text-[15.5px] font-semibold">Yêu cầu trước của xưởng</h2>
              <ul className="mt-3 space-y-3 text-[13.5px]">
                {change.history.map((h) => (
                  <li key={h.id}>
                    <p className="text-[var(--text-primary)]">
                      Đổi {h.kinds.map((k) => CHANGE_KIND_LABEL[k].toLowerCase()).join(', ')} ·{' '}
                      <span
                        className={
                          h.status === 'REJECTED'
                            ? 'text-[var(--status-danger-fg)]'
                            : h.status === 'APPROVED'
                              ? 'text-[var(--status-success-fg)]'
                              : ''
                        }
                      >
                        {CHANGE_STATUS_LABEL[h.status]}
                      </span>
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {formatDateTime(h.decidedAt ?? h.createdAt)}
                      {h.reason && ` · ${h.reason}`}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <DecisionDialog
        change={change}
        decision={pending}
        onClose={() => setPending(null)}
        onDone={(next) => {
          setChange(next);
          setPending(null);
          toast({
            type: 'success',
            title: next.status === 'APPROVED' ? 'Đã duyệt yêu cầu' : 'Đã từ chối yêu cầu',
          });
        }}
        onConflict={(message) => {
          setPending(null);
          toast({ type: 'warning', title: message });
          void load();
        }}
      />
    </div>
  );
}

function Value({
  fields,
  field,
  strong,
}: {
  fields: ShopFields;
  field: 'name' | 'address' | 'pin';
  strong?: boolean;
}) {
  const cls = strong ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-primary)]';
  if (field !== 'pin') return <span className={cls}>{fields[field] ?? '—'}</span>;
  if (fields.latitude === null || fields.longitude === null) {
    return <span className="text-[var(--text-muted)]">Chưa có ghim</span>;
  }
  return (
    <div className="space-y-1.5">
      <MapPinPreview latitude={fields.latitude} longitude={fields.longitude} />
      <a
        href={mapsHref(fields.latitude, fields.longitude)}
        target="_blank"
        rel="noreferrer"
        className={`inline-flex cursor-pointer items-center gap-1 tabular-nums hover:underline ${cls}`}
      >
        <MapPin size={14} strokeWidth={1.75} aria-hidden />
        {fields.latitude.toFixed(6)}, {fields.longitude.toFixed(6)}
        <ExternalLink size={12} strokeWidth={1.75} aria-hidden />
      </a>
    </div>
  );
}

function DecisionDialog({
  change,
  decision,
  onClose,
  onDone,
  onConflict,
}: {
  change: ShopChangeDetail;
  decision: 'APPROVE' | 'REJECT' | null;
  onClose: () => void;
  onDone: (next: ShopChangeDetail) => void;
  onConflict: (message: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const approve = decision === 'APPROVE';
  const close = () => {
    if (busy) return;
    setReason('');
    setError('');
    onClose();
  };
  const submit = async () => {
    const trimmed = reason.trim();
    if (!approve && (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX)) {
      setError('Vui lòng nhập lý do (ít nhất 10 ký tự) để người nộp biết cần xử lý gì.');
      return;
    }
    setBusy(true);
    try {
      const next = await decideShopChange(
        change.id,
        approve ? 'APPROVE' : 'REJECT',
        approve ? undefined : trimmed,
      );
      setReason('');
      setError('');
      onDone(next);
    } catch (err) {
      if (err instanceof ApiError && err.code === ERR_INVALID_REASON) setError(err.message);
      else if (err instanceof ApiError && err.code === ERR_ALREADY_HANDLED) onConflict(err.message);
      else
        setError(
          err instanceof ApiError ? err.message : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
        );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={decision !== null} onOpenChange={(next) => !next && close()}>
      {decision && (
        <DialogContent
          title={approve ? 'Duyệt yêu cầu đổi thông tin?' : 'Từ chối yêu cầu đổi thông tin?'}
          description={
            approve
              ? 'Gian hàng và bản đồ hiện thông tin mới ngay. Chủ xưởng nhận thông báo.'
              : 'Gian hàng giữ thông tin cũ, chủ xưởng thấy lý do và chỉnh lại ghim được.'
          }
        >
          <div className="flex flex-col gap-4 pt-1">
            {!approve && (
              <Textarea
                label="Lý do từ chối"
                value={reason}
                rows={3}
                maxLength={REASON_MAX}
                placeholder="Ví dụ: Địa chỉ mới không khớp với vị trí ghim trên bản đồ."
                description={`Từ ${REASON_MIN} đến ${REASON_MAX} ký tự · ${reason.trim().length}/${REASON_MAX}`}
                error={error || undefined}
                onChange={(e) => (setReason(e.target.value), setError(''))}
              />
            )}
            {approve && error && <Alert tone="danger" title={error} />}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" disabled={busy} onClick={close}>
                Đóng
              </Button>
              <Button
                variant={approve ? 'primary' : 'danger'}
                loading={busy}
                onClick={() => void submit()}
              >
                {approve ? 'Duyệt' : 'Từ chối'}
              </Button>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

function BackLink() {
  return (
    <Link
      href={moderationHref('shop-changes')}
      className="-my-2 inline-flex min-h-10 cursor-pointer items-center gap-1.5 py-2 text-[14px] font-medium text-[var(--brand-bamboo)] hover:underline"
    >
      <ArrowLeft size={15} strokeWidth={1.75} />
      Đổi thông tin xưởng
    </Link>
  );
}
