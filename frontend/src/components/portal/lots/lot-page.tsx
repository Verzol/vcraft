'use client';

import { ArrowLeft, BookOpen, Check, LockKeyhole, Pencil, RotateCcw, Truck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { ApiError, apiFetch } from '@/lib/api-client';
import { LotForm } from './lot-form';
import {
  dateText,
  errorText,
  LotBadge,
  lotSource,
  LotsError,
  lotsPath,
  panel,
  qrFailure,
  subtext,
  type LotDetail,
  type LotState,
} from './lot-ui';

const actionLabels = { COMPLETED: 'Hoàn thành', IN_PROGRESS: 'Mở lại', SHIPPED: 'Đã xuất xưởng' };
const noSteps = 'Lô chưa có mốc sản xuất nào. Hãy thêm ít nhất một mốc trước khi hoàn thành.';
const heading = 'font-display text-xl font-semibold text-[var(--text-primary)]';

function confirmation(state: LotState, lot: LotDetail) {
  switch (state) {
    case 'COMPLETED':
      return `Xác nhận xưởng đã sản xuất xong toàn bộ ${lot.quantity.toLocaleString('vi-VN')} sản phẩm và nhật ký đã ghi đủ các công đoạn. Thông tin lô và các mốc sẽ bị khóa cho đến khi mở lại.`;
    case 'IN_PROGRESS':
      return 'Xưởng có thể sửa thông tin và ghi tiếp nhật ký. Các mốc sửa hoặc thêm sau khi mở lại sẽ mang nhãn “Đã chỉnh sửa”.';
    case 'SHIPPED':
      return 'Xác nhận toàn bộ hàng của lô đã rời xưởng. Không thể mở lại lô, sửa thông tin hoặc thay đổi các mốc. Sau đó chỉ có thể thêm ghi chú đính chính.';
  }
}

function timeText(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

function Journal({ lot }: { lot: LotDetail }) {
  return (
    <section className={panel + ' min-w-0 p-5'}>
      <h2 className={heading}>Nhật ký sản xuất</h2>
      {!lot.steps.length ? (
        <EmptyState
          icon={<BookOpen size={20} />}
          title="Chưa có mốc sản xuất"
          description="Cần ít nhất một mốc để hoàn thành lô."
        />
      ) : (
        <ol className="mt-5 space-y-5">
          {lot.steps.map((step) => (
            <li
              key={step.id}
              className="border-l-2 border-[var(--border)] pl-4 [overflow-wrap:anywhere]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <time dateTime={step.stepDate} className={subtext}>
                  {dateText(step.stepDate)}
                </time>
                {step.isEdited && (
                  <Badge tone="warning" size="sm">
                    Đã chỉnh sửa
                  </Badge>
                )}
              </div>
              <h3 className="my-1 font-semibold">{step.title}</h3>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{step.body}</p>
              {!!step.images.length && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {step.images.map(({ url, thumbnailUrl }, i) => (
                    <Image
                      key={url}
                      unoptimized
                      src={thumbnailUrl ?? url}
                      alt={`${step.title}, ảnh ${i + 1}`}
                      width={112}
                      height={112}
                      className="size-24 rounded-[var(--radius-sm)] object-cover"
                    />
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {!!lot.corrections.length && (
        <div className="mt-5 space-y-3 border-t border-[var(--border)] pt-4">
          <h3 className="font-semibold">Ghi chú đính chính</h3>
          {lot.corrections.map((note) => (
            <article key={note.id} className="text-sm [overflow-wrap:anywhere]">
              <p className={subtext}>
                {timeText(note.createdAt)}
                {note.stepId &&
                  ' · ' +
                    (lot.steps.find((step) => step.id === note.stepId)?.title ?? 'Mốc sản xuất')}
              </p>
              <p className="mt-1 whitespace-pre-wrap">{note.body}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function Summary({ lot }: { lot: LotDetail }) {
  const entries = [
    [lot.productId ? 'Sản phẩm' : 'Đơn đặt riêng', lot.product?.name ?? lot.order?.code],
    ['Phân loại', lot.category.name],
    ['Số lượng', lot.quantity.toLocaleString('vi-VN') + ' sản phẩm'],
    ['Ngày bắt đầu', dateText(lot.startDate)],
  ];
  if (lot.productId)
    entries.push(['Trên trang sản phẩm', lot.listOnProduct ? 'Hiển thị' : 'Không hiển thị']);
  if (lot.reopenedAt) entries.push(['Lần mở lại gần nhất', timeText(lot.reopenedAt)]);
  return (
    <section className={panel + ' min-w-0 space-y-4 p-5'}>
      <h2 className={heading}>Thông tin lô</h2>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {entries.map(([label, value]) => (
          <div key={label}>
            <dt className={subtext}>{label}</dt>
            <dd className="mt-1 font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {lot.description && (
        <p className="whitespace-pre-wrap border-t border-[var(--border)] pt-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
          {lot.description}
        </p>
      )}
      {lot.state !== 'IN_PROGRESS' && (
        <p className={subtext + ' flex items-start gap-2'}>
          <LockKeyhole size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          {lot.state === 'COMPLETED'
            ? 'Thông tin và các mốc đã khóa. Mở lại lô để chỉnh sửa.'
            : 'Lô đã xuất xưởng, không thể mở lại. Nếu cần, hãy thêm ghi chú đính chính.'}
        </p>
      )}
    </section>
  );
}

function LotQr({ lot, busy, retry }: { lot: LotDetail; busy: boolean; retry: () => void }) {
  return (
    <aside className={panel + ' min-w-0 space-y-3 p-5'}>
      <h2 className={heading}>Mã QR của lô</h2>
      {lot.qrDataUrl ? (
        <Image
          src={lot.qrDataUrl}
          unoptimized
          alt={'Mã QR của lô ' + lot.code}
          width={320}
          height={320}
          className="mx-auto w-full max-w-64 rounded-[var(--radius-sm)]"
        />
      ) : (
        <Alert tone="warning" title="Chưa sinh mã QR thành công. Vui lòng thử lại.">
          <Button type="button" variant="secondary" loading={busy} onClick={retry}>
            Sinh lại QR
          </Button>
        </Alert>
      )}
      <p className={subtext}>Mọi sản phẩm trong lô dùng chung mã QR và đường dẫn cố định này.</p>
      <p className="select-all rounded-[var(--radius-sm)] bg-[var(--surface-muted)] p-3 text-sm [overflow-wrap:anywhere]">
        {lot.qrUrl}
      </p>
    </aside>
  );
}

export function LotPage({ id }: { id: string }) {
  const { toast } = useToastStack();
  const [lot, setLot] = useState<LotDetail>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<LotState>();
  const busy = loading || saving;
  const valid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);
  const path = lotsPath + '/' + id;
  function reload() {
    setLoading(true);
    setError(undefined);
    setEditing(false);
    setRevision((value) => value + 1);
  }
  useEffect(() => {
    if (!valid) return;
    const ctrl = new AbortController();
    const { signal } = ctrl;
    apiFetch<LotDetail>(path, { signal, cache: 'no-store' })
      .then((value) => {
        if (!signal.aborted) setLot(value);
      })
      .catch((cause) => {
        if (signal.aborted) return;
        const saved = qrFailure(cause);
        if (saved && saved.id === id) {
          setLot(saved);
          toast({ type: 'error', title: errorText(cause), duration: 6000 });
        } else setError(cause);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [valid, id, path, revision, toast]);

  async function confirm() {
    if (!target || busy) return;
    setSaving(true);
    try {
      await apiFetch(path + '/state', { method: 'POST', body: { state: target } });
      toast({
        type: 'success',
        title:
          target === 'IN_PROGRESS'
            ? 'Đã mở lại lô'
            : target === 'COMPLETED'
              ? 'Đã hoàn thành lô'
              : 'Lô đã xuất xưởng',
      });
      reload();
    } catch (cause) {
      if (cause instanceof ApiError && [403, 404].includes(cause.status)) setError(cause);
      else {
        toast({ type: 'error', title: errorText(cause), duration: 6000 });
        reload();
      }
    } finally {
      setSaving(false);
      setTarget(undefined);
    }
  }

  if (!valid || error)
    return (
      <LotsError
        detail
        error={error ?? new ApiError(404, 'ERR-SYS-06', 'Không tìm thấy lô sản xuất.')}
        retry={reload}
      />
    );
  if (!lot) return <LoadingState label="Đang tải thông tin lô..." />;
  return (
    <section className="space-y-5" aria-busy={busy}>
      <Link
        className={subtext + ' inline-flex min-h-10 items-center gap-2 hover:underline'}
        href={lotsPath}
      >
        <ArrowLeft size={16} />
        Danh sách lô
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-sm text-[var(--text-secondary)]">{lot.code}</span>
            <LotBadge state={lot.state} />
          </div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-[var(--text-primary)] [overflow-wrap:anywhere]">
            {lot.name}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {lot.state === 'IN_PROGRESS' && (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
                <Pencil size={16} /> Sửa
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  if (lot.steps.length) setTarget('COMPLETED');
                  else {
                    toast({ type: 'error', title: noSteps, duration: 6000 });
                    reload();
                  }
                }}
              >
                <Check size={16} /> Hoàn thành
              </Button>
            </>
          )}
          {lot.state === 'COMPLETED' && (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setTarget('IN_PROGRESS')}>
                <RotateCcw size={16} /> Mở lại
              </Button>
              <Button disabled={busy} onClick={() => setTarget('SHIPPED')}>
                <Truck size={16} /> Đã xuất xưởng
              </Button>
            </>
          )}
        </div>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(270px,320px)]">
        <Summary lot={lot} />
        <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <LotQr lot={lot} busy={busy} retry={reload} />
        </div>
        <Journal lot={lot} />
      </div>
      {editing && (
        <LotForm lot={lot} onClose={() => setEditing(false)} onSaved={reload} onDenied={setError} />
      )}
      {target && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !saving) setTarget(undefined);
          }}
        >
          <DialogContent
            title={actionLabels[target] + ' · ' + lot.code}
            description={confirmation(target, lot)}
          >
            <p className={subtext + ' mb-5 [overflow-wrap:anywhere]'}>
              {lot.name} · {lotSource(lot)}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" disabled={saving} onClick={() => setTarget(undefined)}>
                Hủy
              </Button>
              <Button loading={saving} onClick={confirm}>
                {actionLabels[target]}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
