'use client';

import { BookOpen, LockKeyhole, Pencil, Plus, Trash2 } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import type { ApiError } from '@/lib/api-client';
import { lockMessage, type Action } from './logbook';
import { LogbookDialog } from './logbook-dialog';
import { dateText, panel, subtext, timeText, type LotDetail } from './lot-ui';

export function LotJournal({
  lot,
  busy,
  reload,
  onDenied,
}: {
  lot: LotDetail;
  busy: boolean;
  reload: () => void;
  onDenied: (error: ApiError) => void;
}) {
  const [action, setAction] = useState<Action>();
  const { toast } = useToastStack();
  const editable = lot.state === 'IN_PROGRESS';
  const shipped = lot.state === 'SHIPPED';

  function open(next: Action) {
    const reason = lockMessage(lot.state, next.kind);
    if (reason) toast({ type: 'error', title: reason, duration: 6000 });
    else setAction(next);
  }

  return (
    <section className={panel + ' min-w-0 p-5'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
          Nhật ký sản xuất
        </h2>
        <Button
          disabled={busy}
          variant={editable ? 'primary' : 'ghost'}
          onClick={() => open({ kind: 'create' })}
        >
          {editable ? <Plus size={16} /> : <LockKeyhole size={16} />} Thêm mốc
        </Button>
      </div>
      {lot.everCompleted && editable && (
        <p className={subtext + ' mt-2'}>
          Lô đã mở lại. Mốc thêm hoặc sửa từ bây giờ sẽ có nhãn “Đã chỉnh sửa”.
        </p>
      )}
      {!lot.steps.length ? (
        <EmptyState
          icon={<BookOpen size={20} />}
          title="Chưa có mốc sản xuất"
          description="Cần ít nhất một mốc để hoàn thành lô."
        />
      ) : (
        <ol aria-label="Các mốc theo ngày sản xuất" className="mt-5 space-y-6">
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
                  {step.images.map(({ id, url, thumbnailUrl }, i) => (
                    <a key={id} href={url} target="_blank" rel="noreferrer" title="Mở ảnh gốc">
                      <Image
                        unoptimized
                        src={thumbnailUrl ?? url}
                        alt={`${step.title}, ảnh ${i + 1}`}
                        width={112}
                        height={112}
                        className="size-24 rounded-[var(--radius-sm)] object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2">
                <time dateTime={step.createdAt} className={subtext}>
                  Ghi lúc {timeText(step.createdAt)}
                </time>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    disabled={busy}
                    aria-label={'Sửa mốc ' + step.title}
                    onClick={() => open({ kind: 'edit', step })}
                  >
                    {editable ? <Pencil size={15} /> : <LockKeyhole size={15} />} Sửa
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    aria-label={'Xóa mốc ' + step.title}
                    className={editable ? 'text-[var(--danger)]' : undefined}
                    onClick={() => open({ kind: 'delete', step })}
                  >
                    {editable ? <Trash2 size={15} /> : <LockKeyhole size={15} />} Xóa
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-5 space-y-3 border-t border-[var(--border)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {lot.corrections.length > 0 && <h3 className="font-semibold">Ghi chú đính chính</h3>}
          <Button
            disabled={busy}
            variant={shipped ? 'primary' : 'ghost'}
            onClick={() => open({ kind: 'correction' })}
          >
            {shipped ? <Plus size={16} /> : <LockKeyhole size={16} />} Thêm ghi chú đính chính
          </Button>
        </div>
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
      {action && (
        <LogbookDialog
          lot={lot}
          action={action}
          onClose={() => setAction(undefined)}
          onDenied={onDenied}
          onSaved={() => {
            setAction(undefined);
            reload();
          }}
        />
      )}
    </section>
  );
}
