'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Input } from '@/components/arc/input/input';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  alreadyApplied,
  messages,
  resolveImages,
  today,
  validateField,
  type Action,
  type Fields,
  type Payload,
  type Photo,
} from './logbook';
import { dateText, lotsPath, qrFailure, subtext, type LotDetail } from './lot-ui';
import { StepPhotos } from './step-photos';

type Field = keyof Fields;
type Errors = Partial<Record<Field | 'imageIds', string>>;
type Props = {
  lot: LotDetail;
  action: Action;
  onClose: () => void;
  onSaved: () => void;
  onDenied: (cause: ApiError) => void;
};

const labels = {
  create: ['Thêm mốc sản xuất', 'Lưu mốc', 'Đã thêm mốc sản xuất'],
  edit: ['Sửa mốc sản xuất', 'Lưu mốc', 'Đã cập nhật mốc sản xuất'],
  delete: ['Xóa mốc sản xuất', 'Xóa mốc', 'Đã xóa mốc sản xuất'],
  correction: ['Thêm ghi chú đính chính', 'Đăng', 'Đã đăng ghi chú đính chính'],
};

async function readBack(path: string) {
  try {
    return await apiFetch<LotDetail>(path, { cache: 'no-store' });
  } catch (cause) {
    const lot = qrFailure(cause);
    if (lot) return lot;
    throw cause;
  }
}

export function LogbookDialog({ lot, action, onClose, onSaved, onDenied }: Props) {
  const { toast } = useToastStack();
  const { kind } = action;
  const step = 'step' in action ? action.step : undefined;
  const isStep = kind === 'create' || kind === 'edit';
  const [title, submit, success] = labels[kind];
  const fields: Field[] = isStep
    ? ['stepDate', 'title', 'body']
    : kind === 'correction'
      ? ['body']
      : [];
  const form = useRef<HTMLFormElement>(null);
  const uploaded = useRef(new WeakMap<File, string>());
  const uncertain = useRef<Payload | null>(null);
  const [values, setValues] = useState<Fields>({
    stepDate: step?.stepDate ?? today(),
    title: step?.title ?? '',
    body: step?.body ?? '',
  });
  const [photos, setPhotos] = useState<Photo[]>(
    () =>
      step?.images.map(({ id, thumbnailUrl, url }) => ({ id, preview: thumbnailUrl ?? url })) ?? [],
  );
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(false);
  const [conflict, setConflict] = useState('');
  const [progress, setProgress] = useState('');
  const path = lotsPath + '/' + lot.id;
  const disabled = saving || !!conflict;

  function control(field: Field) {
    return {
      id: 'logbook-' + field,
      value: values[field],
      required: true,
      disabled,
      error: errors[field] || undefined,
      onChange: (event: { target: { value: string } }) => {
        const value = event.target.value;
        setValues((current) => ({ ...current, [field]: value }));
        if (errors[field])
          setErrors((current) => ({
            ...current,
            [field]: validateField(field, value, lot.startDate),
          }));
      },
      onBlur: () => {
        if (values[field])
          setErrors((current) => ({
            ...current,
            [field]: validateField(field, values[field], lot.startDate),
          }));
      },
    };
  }

  function report(next: Errors) {
    setErrors(next);
    const first = fields.find((field) => next[field]) ?? 'imageIds';
    requestAnimationFrame(() =>
      form.current?.querySelector<HTMLElement>('#logbook-' + first)?.focus(),
    );
  }

  async function upload(file: File) {
    setProgress(
      'Đang tải ảnh ' +
        (photos.findIndex((p) => 'file' in p && p.file === file) + 1) +
        '/' +
        photos.length,
    );
    const data = new FormData();
    data.append('ownerKind', 'LOT_STEP');
    data.append('purpose', 'GALLERY');
    data.append('file', file);
    try {
      const asset = await apiFetch<{ id: string }>('/assets/upload', {
        method: 'POST',
        body: data,
      });
      return asset.id;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 422 || error.status === 413))
        setPhotos((current) =>
          current.filter((photo) => !('file' in photo) || photo.file !== file),
        );
      throw error;
    }
  }

  async function payload() {
    const body: Payload = {};
    for (const field of fields) {
      const value = values[field].trim();
      if (value !== step?.[field]) body[field] = value;
    }
    if (isStep) {
      const ids = await resolveImages(photos, uploaded.current, upload);
      if (
        !step ||
        ids.length !== step.images.length ||
        ids.some((id, i) => id !== step.images[i].id)
      )
        body.imageIds = ids;
    }
    return body;
  }

  function done() {
    toast({ type: 'success', title: success });
    onSaved();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    setRetry(false);
    const next: Errors = {};
    for (const field of fields) {
      const message = validateField(field, values[field], lot.startDate);
      if (message) next[field] = message;
    }
    if (isStep && !photos.length) next.imageIds = messages.missing;
    if (Object.keys(next).length) return report(next);
    setErrors({});
    setSaving(true);
    try {
      const body = await payload();
      if (uncertain.current) {
        const latest = await readBack(path);
        if (alreadyApplied(lot, latest, action, uncertain.current)) {
          if (alreadyApplied(lot, latest, action, body)) return done();
          setConflict(
            'Lần lưu trước đã thành công. Hãy kiểm tra lại nhật ký trước khi thay đổi tiếp.',
          );
          return;
        }
        uncertain.current = null;
      }
      if (kind === 'edit' && !Object.keys(body).length) return onClose();
      const route = kind === 'correction' ? '/corrections' : '/steps' + (step ? '/' + step.id : '');
      setProgress('');
      uncertain.current = body;
      await apiFetch(path + route, {
        method: kind === 'delete' ? 'DELETE' : kind === 'edit' ? 'PATCH' : 'POST',
        body: kind === 'delete' ? undefined : body,
      });
      uncertain.current = null;
      done();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status < 500) {
        uncertain.current = null;
        if (cause.status === 403 || cause.status === 404) return onDenied(cause);
        if (cause.status === 409) {
          toast({ type: 'error', title: cause.message, duration: 6000 });
          setConflict(cause.message);
          return;
        }
        if (cause.code === 'ERR-UC15-02') return report({ imageIds: messages.missing });
        if (cause.code === 'ERR-UC15-03' || cause.code === 'ERR-SYS-08' || cause.status === 413)
          return report({ imageIds: messages.image });
        if (cause.status === 422) {
          const rejected = cause.details?.errors;
          const invalid: Errors = {};
          if (Array.isArray(rejected))
            for (const field of fields)
              if (rejected.includes(field)) invalid[field] = cause.message;
          return report(Object.keys(invalid).length ? invalid : { body: cause.message });
        }
      }
      setRetry(true);
      toast({
        type: 'error',
        title: messages.failed,
        duration: 6000,
        action: { label: 'Thử lại', onClick: () => form.current?.requestSubmit() },
      });
    } finally {
      setProgress('');
      setSaving(false);
    }
  }

  const close = conflict ? onSaved : onClose;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close();
      }}
    >
      <DialogContent
        title={title}
        className="!w-[min(580px,94vw)]"
        description={lot.code + ' · ' + (step ? dateText(step.stepDate) : lot.name)}
      >
        <form ref={form} onSubmit={save} noValidate className="space-y-4">
          {kind === 'delete' && step && (
            <p className="text-sm [overflow-wrap:anywhere]">
              Xóa mốc “{step.title}” cùng các ảnh minh chứng khỏi nhật ký? Không thể hoàn tác.
            </p>
          )}
          {isStep && (
            <>
              <Input
                {...control('stepDate')}
                type="date"
                min={lot.startDate}
                max={today()}
                label="Ngày mốc"
                description={'Lô bắt đầu ngày ' + dateText(lot.startDate) + '.'}
              />
              <Input
                {...control('title')}
                label="Tên công đoạn"
                placeholder="Ví dụ: Đan thân giỏ"
                description="Tối đa 100 ký tự."
              />
            </>
          )}
          {kind === 'correction' && (
            <Alert tone="warning" title="Ghi chú sẽ được công khai cho cả lô.">
              Không thể sửa hoặc xóa sau khi đăng. Các mốc cũ vẫn giữ nguyên.
            </Alert>
          )}
          {kind !== 'delete' && (
            <Textarea
              {...control('body')}
              rows={4}
              label={isStep ? 'Mô tả mốc' : 'Nội dung đính chính'}
              description="Tối đa 1.000 ký tự. Không nhập thông tin cá nhân của người mua."
            />
          )}
          {isStep && (
            <StepPhotos
              photos={photos}
              disabled={disabled}
              error={errors.imageIds}
              onChange={(next, error) => {
                setPhotos(next);
                setErrors((current) => ({ ...current, imageIds: error }));
              }}
            />
          )}
          {fields.some((field) => errors[field]) && (
            <Alert tone="danger" title={messages.invalid} />
          )}
          {progress && (
            <p role="status" className={subtext}>
              {progress}…
            </p>
          )}
          {conflict && <Alert tone="warning" title={conflict} />}
          {retry && (
            <p role="alert" className="text-sm text-[var(--danger)]">
              {messages.failed}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" disabled={saving} onClick={close}>
              {conflict ? 'Xem lại lô' : 'Hủy'}
            </Button>
            {!conflict && (
              <Button
                type="submit"
                variant={kind === 'delete' ? 'danger' : 'primary'}
                loading={saving}
              >
                {retry ? 'Thử lại' : submit}
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
