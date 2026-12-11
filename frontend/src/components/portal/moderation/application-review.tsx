'use client';

import { ArrowLeft, Check, ExternalLink, PencilLine, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Textarea } from '@/components/arc/textarea/textarea';
import { Timeline, type TimelineEvent } from '@/components/arc/timeline/timeline';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import {
  decideApplication,
  ERR_ALREADY_HANDLED,
  ERR_INVALID_REASON,
  formatDateTime,
  getApplication,
  HISTORY_LABEL,
  REASON_MAX,
  REASON_MIN,
  STATUS_LABEL,
  STATUS_TONE,
  type ApplicationDetail,
  type Decision,
} from '@/lib/admin-applications';
import { ApiError } from '@/lib/api-client';
import { buildAreaUrl } from '@/lib/area-url';
import type { ApplicationImage } from '@/lib/seller-application';

const LIST_HREF = buildAreaUrl('ADMIN', '/moderation');

const DECISIONS: Record<
  Decision,
  {
    label: string;
    title: string;
    description: string;
    confirm: string;
    variant: 'primary' | 'secondary' | 'danger';
  }
> = {
  APPROVE: {
    label: 'Duyệt',
    title: 'Duyệt hồ sơ bán hàng?',
    description:
      'Tài khoản được cấp quyền bán và có gian hàng ở trạng thái Đang chuẩn bị, điền sẵn thông tin từ hồ sơ.',
    confirm: 'Duyệt hồ sơ',
    variant: 'primary',
  },
  REQUEST_REVISION: {
    label: 'Yêu cầu chỉnh sửa',
    title: 'Yêu cầu chỉnh sửa hồ sơ',
    description: 'Người nộp thấy lý do, sửa và gửi lại trên cùng hồ sơ.',
    confirm: 'Gửi yêu cầu chỉnh sửa',
    variant: 'secondary',
  },
  REJECT: {
    label: 'Từ chối hẳn',
    title: 'Từ chối hẳn hồ sơ?',
    description: 'Người nộp sẽ không gửi lại được hồ sơ này. Tài khoản vẫn mua hàng bình thường.',
    confirm: 'Từ chối hẳn',
    variant: 'danger',
  },
};

/** UC-02 steps 2-7 and Alt-01..04: one application, its private proofs, history and the decision. */
export function ApplicationReview({ id }: { id: string }) {
  const { toast } = useToastStack();
  const [app, setApp] = useState<ApplicationDetail | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Decision | null>(null);
  const [zoom, setZoom] = useState<ApplicationImage | null>(null);

  const load = useCallback(async () => {
    try {
      setApp(await getApplication(id));
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được hồ sơ.');
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    getApplication(id)
      .then((d) => active && setApp(d))
      .catch((err: unknown) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Không tải được hồ sơ.');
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
  if (!app) return <LoadingState size="section" label="Đang tải hồ sơ..." />;

  const rows: [string, string | null][] = [
    ['Tên xưởng', app.shopName],
    ['Địa chỉ trong làng', app.proposedAddress],
    ['Năm bắt đầu làm nghề', app.startedYear ? String(app.startedYear) : 'Không ghi'],
    ['Giới thiệu ngắn', app.intro || 'Không ghi'],
    ['Chủ hộ', app.applicant.fullName],
    ['Email', app.applicant.email],
    ['Số điện thoại liên hệ', app.privatePhone],
    ['Ngày gửi', formatDateTime(app.submittedAt)],
  ];

  return (
    <div className="space-y-5">
      <BackLink />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
          {app.shopName}
        </h1>
        <Badge tone={STATUS_TONE[app.status]} dot>
          {STATUS_LABEL[app.status]}
        </Badge>
        {app.revision > 1 && <Badge tone="warning">Gửi lại · lần {app.revision}</Badge>}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Panel title="Thông tin hồ sơ">
            <dl className="grid gap-x-6 gap-y-2.5 text-[14.5px] sm:grid-cols-[180px_1fr]">
              {rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-[var(--text-muted)]">{label}</dt>
                  <dd className="whitespace-pre-line text-[var(--text-primary)]">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel
            title={`Minh chứng hộ làng nghề (${app.proofs.length})`}
            note="Chỉ Ban quản lý xem"
          >
            <Gallery images={app.proofs} onOpen={setZoom} />
          </Panel>

          <Panel title={`Ảnh xưởng (${app.photos.length})`} note="Điền sẵn vào gian hàng khi duyệt">
            <Gallery images={app.photos} onOpen={setZoom} />
          </Panel>
        </div>

        <div className="space-y-5 lg:sticky lg:top-24">
          <Panel title="Quyết định">
            {app.status === 'PENDING' ? (
              <div className="flex flex-col gap-2.5">
                <p className="text-[14px] text-[var(--text-secondary)]">
                  Đối chiếu minh chứng với thông tin xưởng trước khi quyết định.
                </p>
                <Button onClick={() => setPending('APPROVE')}>
                  <Check size={16} strokeWidth={2} />
                  Duyệt
                </Button>
                <Button variant="secondary" onClick={() => setPending('REQUEST_REVISION')}>
                  <PencilLine size={16} strokeWidth={1.75} />
                  Yêu cầu chỉnh sửa
                </Button>
                <Button variant="ghost" onClick={() => setPending('REJECT')}>
                  <X size={16} strokeWidth={1.75} />
                  Từ chối hẳn
                </Button>
              </div>
            ) : (
              <div className="space-y-2 text-[14px]">
                <p className="text-[var(--text-primary)]">
                  {STATUS_LABEL[app.status]}
                  {app.reviewer && ` bởi ${app.reviewer.fullName}`}
                  {app.decidedAt && ` lúc ${formatDateTime(app.decidedAt)}`}.
                </p>
                {app.decisionReason && (
                  <p className="text-[var(--text-secondary)]">Lý do: {app.decisionReason}</p>
                )}
                {app.status === 'NEEDS_REVISION' && (
                  <p className="text-[var(--text-muted)]">
                    Đang chờ người nộp chỉnh sửa và gửi lại.
                  </p>
                )}
                {app.shop && (
                  <Link
                    href={`/shops/${app.shop.slug}`}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--brand-bamboo)] hover:underline"
                  >
                    Gian hàng (Đang chuẩn bị)
                    <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
                  </Link>
                )}
              </div>
            )}
          </Panel>

          <Panel title="Lịch sử xử lý">
            <History app={app} />
          </Panel>
        </div>
      </div>

      <DecisionDialog
        app={app}
        decision={pending}
        onClose={() => setPending(null)}
        onDone={(next, decision) => {
          setApp(next);
          setPending(null);
          toast({ type: 'success', title: `Đã ${DECISIONS[decision].label.toLowerCase()} hồ sơ` });
        }}
        onConflict={() => {
          setPending(null);
          toast({
            type: 'warning',
            title:
              'Nội dung này đã được xử lý hoặc vừa thay đổi. Vui lòng tải lại để xem trạng thái mới.',
          });
          void load();
        }}
      />

      <Dialog open={zoom !== null} onOpenChange={(open) => !open && setZoom(null)}>
        {zoom && (
          <DialogContent title={zoom.originalFilename} className="!max-w-[min(960px,92vw)]">
            {/* eslint-disable-next-line @next/next/no-img-element -- private image served by the session-checked content route */}
            <img
              src={zoom.url}
              alt={zoom.originalFilename}
              className="max-h-[75vh] w-full rounded-[var(--radius-sm)] object-contain"
            />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function DecisionDialog({
  app,
  decision,
  onClose,
  onDone,
  onConflict,
}: {
  app: ApplicationDetail;
  decision: Decision | null;
  onClose: () => void;
  onDone: (next: ApplicationDetail, decision: Decision) => void;
  onConflict: () => void;
}) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const meta = decision ? DECISIONS[decision] : null;
  const needsReason = decision !== null && decision !== 'APPROVE';

  const reset = () => {
    setReason('');
    setReasonError('');
    setFormError('');
  };

  const submit = async () => {
    if (!decision) return;
    const trimmed = reason.trim();
    if (needsReason && (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX)) {
      setReasonError('Vui lòng nhập lý do (ít nhất 10 ký tự) để người nộp biết cần xử lý gì.');
      return;
    }
    setBusy(true);
    try {
      const next = await decideApplication(app.id, decision, needsReason ? trimmed : undefined);
      reset();
      onDone(next, decision);
    } catch (err) {
      if (err instanceof ApiError && err.code === ERR_ALREADY_HANDLED) {
        reset();
        onConflict();
      } else if (err instanceof ApiError && err.code === ERR_INVALID_REASON) {
        setReasonError(err.message);
      } else {
        setFormError(
          err instanceof ApiError ? err.message : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={decision !== null}
      onOpenChange={(open) => {
        if (!open && !busy) {
          reset();
          onClose();
        }
      }}
    >
      {meta && (
        <DialogContent title={meta.title} description={meta.description}>
          <div className="flex flex-col gap-4 pt-1">
            {formError && <Alert tone="danger" title={formError} />}
            <p className="text-[14px] text-[var(--text-secondary)]">
              Xưởng <strong className="text-[var(--text-primary)]">{app.shopName}</strong> ·{' '}
              {app.applicant.fullName}
            </p>
            {needsReason && (
              <Textarea
                label="Lý do"
                value={reason}
                rows={4}
                maxLength={REASON_MAX}
                placeholder="Ví dụ: Ảnh giấy xác nhận bị mờ, chưa đọc được tên thôn."
                description={`${reason.trim().length}/${REASON_MAX} · ít nhất ${REASON_MIN} ký tự, người nộp sẽ thấy lý do này`}
                error={reasonError || undefined}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (reasonError) setReasonError('');
                }}
              />
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  reset();
                  onClose();
                }}
              >
                Hủy
              </Button>
              <Button variant={meta.variant} loading={busy} onClick={() => void submit()}>
                {meta.confirm}
              </Button>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

function History({ app }: { app: ApplicationDetail }) {
  const [now] = useState(() => Date.now());
  const events = useMemo<TimelineEvent[]>(
    () =>
      app.history.map((h) => ({
        id: h.id,
        at: h.occurredAt,
        actor: h.actor?.fullName ?? 'Hệ thống',
        title: `${HISTORY_LABEL[h.action]} (lần ${h.revision})`,
        detail: h.reason ? (
          <p className="text-[14px] text-[var(--text-secondary)]">Lý do: {h.reason}</p>
        ) : undefined,
        tone: h.action === 'APPROVED' ? 'success' : h.action === 'REJECTED' ? 'danger' : 'neutral',
      })),
    [app.history],
  );
  if (events.length === 0) {
    return <p className="text-[14px] text-[var(--text-muted)]">Chưa có lịch sử xử lý.</p>;
  }
  return (
    <Timeline
      events={events}
      now={now}
      label="Lịch sử xử lý hồ sơ"
      locale="vi-VN"
      timeZone="Asia/Ho_Chi_Minh"
      defaultExpanded={events.filter((e) => e.detail).map((e) => e.id)}
    />
  );
}

function Gallery({
  images,
  onOpen,
}: {
  images: ApplicationImage[];
  onOpen: (img: ApplicationImage) => void;
}) {
  if (images.length === 0)
    return <p className="text-[14px] text-[var(--text-muted)]">Không có ảnh.</p>;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {images.map((img) => (
        <li key={img.id}>
          <button
            type="button"
            onClick={() => onOpen(img)}
            aria-label={`Xem lớn ${img.originalFilename}`}
            className="block w-full cursor-zoom-in overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-subtle)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- private image served by the session-checked content route */}
            <img
              src={img.thumbnailUrl ?? img.url}
              alt={img.originalFilename}
              className="aspect-[4/3] w-full object-cover"
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Panel({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15.5px] font-semibold text-[var(--text-primary)]">{title}</h2>
        {note && <span className="text-[12.5px] text-[var(--text-muted)]">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function BackLink() {
  return (
    <Link
      href={LIST_HREF}
      className="inline-flex cursor-pointer items-center gap-1.5 text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    >
      <ArrowLeft size={15} strokeWidth={1.75} aria-hidden />
      Danh sách hồ sơ
    </Link>
  );
}
