import { Copy, Download, ExternalLink, Printer } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Input } from '@/components/arc/input/input';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { ApiError, apiFetch } from '@/lib/api-client';
import { lotsPath, panel, subtext, type LotDetail } from './lot-ui';
import styles from './lot-qr.module.css';

const incomplete = 'Chưa thể tải hoặc in QR. Hãy đánh dấu lô Hoàn thành trước.';
const invalidCount = 'Số tem phải là số nguyên từ 1 đến 1000.';
const exportFailed = 'Chưa tải hoặc in mã QR thành công. Vui lòng thử lại.';

type QrData = {
  code: string;
  productName: string | null;
  orderCode: string | null;
  shopName: string;
  qrDataUrl: string;
  count?: number;
};

type Props = {
  lot: LotDetail;
  busy: boolean;
  reload: () => void;
  onDenied: (error: ApiError) => void;
};

function validCount(text: string) {
  return /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= 1000;
}

function savePng(data: QrData) {
  const link = document.createElement('a');
  link.href = data.qrDataUrl;
  link.download = data.code + '.png';
  link.click();
}

export function LotQr({ lot, busy, reload, onDenied }: Props) {
  const { toast, dismiss } = useToastStack();
  const [copies, setCopies] = useState('');
  const [dialog, setDialog] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<'download' | 'print'>();
  const [job, setJob] = useState<QrData & { count: number }>();
  const input = useRef<HTMLInputElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const retryId = 'lot-qr-retry-' + lot.id;
  const disabled = busy || !!pending || !lot.canExport;

  useEffect(() => {
    const lockedId = !lot.canExport
      ? toast({ type: 'warning', title: incomplete, duration: 6000 })
      : undefined;
    const clearSheet = () => setJob(undefined);
    window.addEventListener('afterprint', clearSheet);
    return () => {
      request.current?.abort();
      window.removeEventListener('afterprint', clearSheet);
      if (lockedId) dismiss(lockedId);
      dismiss(retryId);
    };
  }, [lot.canExport, retryId, toast, dismiss]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(lot.qrUrl);
      toast({ type: 'success', title: 'Đã sao chép đường dẫn' });
    } catch {
      toast({ type: 'error', title: 'Hãy chọn đường dẫn để sao chép thủ công.' });
    }
  }

  async function exportQr(action: 'download' | 'print', count?: string) {
    if (request.current || busy || !lot.canExport) return;
    const ctrl = new AbortController();
    request.current = ctrl;
    setPending(action);
    dismiss(retryId);
    try {
      const query = new URLSearchParams({ action });
      if (count !== undefined) query.set('count', count);
      const data = await apiFetch<QrData>(`${lotsPath}/${lot.id}/qr?${query}`, {
        cache: 'no-store',
        signal: ctrl.signal,
      });
      if (ctrl.signal.aborted) return;
      if (action === 'download') return savePng(data);
      if (!data.count || data.count !== Number(count)) throw new Error('Invalid label count');
      // Mount one print-only sheet outside the portal shell before opening the native dialog.
      const printJob = { ...data, count: data.count };
      flushSync(() => {
        setDialog(false);
        setJob(printJob);
      });
      const image = sheet.current?.querySelector('img');
      if (!image) throw new Error('Missing print image');
      await image.decode();
      if (!ctrl.signal.aborted) window.print();
    } catch (cause) {
      if (ctrl.signal.aborted) return;
      setJob(undefined);
      if (cause instanceof ApiError) {
        if (cause.status === 403 || cause.status === 404) return onDenied(cause);
        if (cause.code === 'ERR-UC16-01') {
          setDialog(false);
          return reload();
        }
        if (cause.code === 'ERR-UC16-02') {
          setCopies(count ?? '');
          setDialog(true);
          setError(invalidCount);
          requestAnimationFrame(() => input.current?.focus());
          return;
        }
      }
      // A modal would trap focus and make the toast action unreachable.
      setDialog(false);
      toast({
        id: retryId,
        type: 'error',
        title: exportFailed,
        duration: 6000,
        action: { label: 'Thử lại', onClick: () => void exportQr(action, count) },
      });
    } finally {
      request.current = null;
      if (!ctrl.signal.aborted) setPending(undefined);
    }
  }

  return (
    <aside className={panel + ' min-w-0 space-y-4 p-5'}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
          Mã QR của lô
        </h2>
        <span className="font-mono text-xs text-[var(--text-secondary)]">{lot.code}</span>
      </div>
      {lot.qrDataUrl ? (
        <Image
          src={lot.qrDataUrl}
          unoptimized
          alt={'Mã QR của lô ' + lot.code}
          width={320}
          height={320}
          className="mx-auto w-full max-w-56 rounded-[var(--radius-sm)]"
        />
      ) : (
        <Alert tone="warning" title="Chưa sinh mã QR thành công. Vui lòng thử lại.">
          <Button type="button" variant="secondary" loading={busy} onClick={reload}>
            Sinh lại QR
          </Button>
        </Alert>
      )}
      {lot.shopStatus === 'PREPARING' && (
        <Alert
          tone="warning"
          title="Gian hàng chưa mở, người quét QR chỉ thấy thông báo xưởng đang chuẩn bị"
        />
      )}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            disabled={disabled}
            loading={pending === 'download'}
            onClick={() => void exportQr('download')}
          >
            <Download size={16} /> Tải QR
          </Button>
          <Button
            disabled={disabled}
            aria-haspopup="dialog"
            loading={pending === 'print'}
            onClick={() => {
              setCopies(String(lot.quantity));
              setError('');
              setDialog(true);
            }}
          >
            <Printer size={16} /> In QR
          </Button>
        </div>
        {!lot.canExport && <p className={subtext}>{incomplete}</p>}
      </div>
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className={subtext}>Mọi sản phẩm trong lô dùng chung đường dẫn cố định này.</p>
        <p className="select-all rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] p-3 text-sm [overflow-wrap:anywhere]">
          {lot.qrUrl}
        </p>
        <Button variant="ghost" className="w-full" onClick={copyLink}>
          <Copy size={16} /> Sao chép link
        </Button>
        <a
          href={lot.qrUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-sm)] text-center text-sm font-medium text-[var(--cta-bg)] hover:bg-[var(--bg-subtle)]"
        >
          <ExternalLink size={16} className="shrink-0" aria-hidden="true" /> Xem trước trang công
          khai
        </a>
      </div>
      {dialog && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!pending) setDialog(open);
          }}
        >
          <DialogContent
            title="In mã QR"
            description={`${lot.code} · ${lot.quantity.toLocaleString('vi-VN')} sản phẩm`}
          >
            <form
              noValidate
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                if (!validCount(copies)) {
                  setError(invalidCount);
                  input.current?.focus();
                  return;
                }
                void exportQr('print', copies);
              }}
            >
              <Input
                ref={input}
                label="Số tem cần in"
                inputMode="numeric"
                required
                value={copies}
                error={error || undefined}
                description="Mỗi lần in từ 1 đến 1000 tem. Bạn có thể in lại nhiều lần."
                disabled={!!pending}
                onChange={(event) => {
                  const value = event.target.value;
                  setCopies(value);
                  if (error && validCount(value)) setError('');
                }}
                onBlur={() => {
                  if (copies && !validCount(copies)) setError(invalidCount);
                }}
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!!pending}
                  onClick={() => setDialog(false)}
                >
                  Hủy
                </Button>
                <Button type="submit" loading={pending === 'print'}>
                  In QR
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {job &&
        createPortal(
          <div className={styles.sheet} ref={sheet} aria-hidden="true">
            {Array.from({ length: job.count }, (_, i) => (
              <div key={i} className={styles.label}>
                <Image
                  unoptimized
                  loading="eager"
                  src={job.qrDataUrl}
                  alt=""
                  width={320}
                  height={320}
                />
                <strong>{job.productName ?? job.orderCode}</strong>
                <span>{job.code}</span>
                <span>{job.shopName}</span>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </aside>
  );
}
