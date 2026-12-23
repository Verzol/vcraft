'use client';

import { Ban } from 'lucide-react';
import { useRef, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { NumberField } from '@/components/arc/number-field/number-field';
import { Textarea } from '@/components/arc/textarea/textarea';
import { ApiError } from '@/lib/api-client';
import { formatVnd } from '@/lib/catalog-data';
import type { OrderView } from '@/lib/checkout';
import {
  cancelOrder,
  ERR_CANCEL_REASON,
  ERR_RESTOCK_QTY,
  REASON_MAX,
  REASON_MIN,
} from '@/lib/orders';

/**
 * SLOT — owner: Giang Tuấn Minh (UC-33). Placed on ready-order detail (Minh) and custom-order
 * detail pages (Hưng Phan, UC-21/22): cancel button/modal, cancel requests, refund banners.
 * Ready orders pass `order` and get the cancel button and dialog; custom orders come with UC-20..22.
 */
export interface OrderCancelSlotProps {
  orderId: string;
  kind: 'READY' | 'CUSTOM';
  viewer: 'BUYER' | 'SELLER';
  /** Ready orders: the view the page shows. */
  order?: OrderView;
  disabled?: boolean;
  onCancelled?: (next: OrderView) => void;
  /** Any error that is not about a field: the page shows it and reloads the order. */
  onError?: (err: unknown) => void;
}

export function OrderCancelSlot({
  kind,
  viewer,
  order,
  disabled,
  onCancelled,
  onError,
}: OrderCancelSlotProps) {
  const [open, setOpen] = useState(false);
  if (kind !== 'READY' || !order?.canCancel) return null;
  return (
    <>
      <Button variant="ghost" disabled={disabled} onClick={() => setOpen(true)}>
        <Ban size={16} strokeWidth={1.75} />
        Hủy đơn
      </Button>
      {open && (
        <CancelDialog
          order={order}
          seller={viewer === 'SELLER'}
          onClose={() => setOpen(false)}
          onCancelled={(next) => {
            setOpen(false);
            onCancelled?.(next);
          }}
          onError={(err) => {
            setOpen(false);
            onError?.(err);
          }}
        />
      )}
    </>
  );
}

/** What happens to the money, said before the cancel is sent (Main Flow step 2, AC-03). */
function refundNote(order: OrderView) {
  if (order.paymentState === 'PAID') {
    return `${formatVnd(order.amount)} đã thanh toán sẽ được hoàn về nguồn thanh toán ban đầu.`;
  }
  return order.paymentMethod === 'COD'
    ? 'Đơn thanh toán khi nhận hàng nên không có tiền để hoàn.'
    : 'Đơn chưa thanh toán nên không có tiền để hoàn.';
}

/**
 * Main Flow step 2-3 and Alt-02 for the buyer (reason optional); Alt-01 for the workshop (reason
 * required, quantity back on sale per line, the rest recorded as damaged).
 */
function CancelDialog({
  order,
  seller,
  onClose,
  onCancelled,
  onError,
}: {
  order: OrderView;
  seller: boolean;
  onClose: () => void;
  onCancelled: (next: OrderView) => void;
  onError: (err: unknown) => void;
}) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [restock, setRestock] = useState<Record<string, number>>(() =>
    Object.fromEntries(order.lines.map((l) => [l.id, l.quantity])),
  );
  const [lineError, setLineError] = useState<{ id: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const reasonBox = useRef<HTMLTextAreaElement>(null);
  const damaged = order.lines.reduce((n, l) => n + l.quantity - (restock[l.id] ?? l.quantity), 0);

  const submit = async () => {
    const trimmed = reason.trim();
    // Alt-15: nothing is sent while the reason is out of range; the buyer may leave it empty.
    if ((seller || trimmed) && (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX)) {
      setReasonError('Vui lòng nhập lý do từ 10 đến 500 ký tự.');
      reasonBox.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const next = await cancelOrder(order.id, {
        fromState: order.state,
        ...(trimmed ? { reason: trimmed } : {}),
        ...(seller
          ? { lines: order.lines.map((l) => ({ lineId: l.id, restockQty: restock[l.id] })) }
          : {}),
      });
      onCancelled(next);
    } catch (err) {
      if (err instanceof ApiError && err.code === ERR_CANCEL_REASON) {
        setReasonError(err.message);
        reasonBox.current?.focus();
      } else if (err instanceof ApiError && err.code === ERR_RESTOCK_QTY) {
        const lineId = (err.details as { lineId?: string } | undefined)?.lineId ?? '';
        setLineError({ id: lineId, message: err.message });
      } else {
        onError(err);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        title={`Hủy đơn ${order.code}?`}
        description={
          seller
            ? 'Người mua sẽ thấy lý do. Đơn đã hủy không khôi phục được.'
            : 'Đơn đã hủy không khôi phục được. Muốn mua lại bạn đặt đơn mới.'
        }
        className={seller ? '!w-[min(560px,94vw)]' : undefined}
      >
        <div className="flex flex-col gap-4 pt-1">
          <dl className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-sm)] border border-[var(--border)] text-[14px]">
            <div className="flex items-baseline justify-between gap-3 px-3 py-2">
              <dt className="text-[var(--text-secondary)]">Tổng thanh toán</dt>
              <dd className="price-tabular font-semibold">{formatVnd(order.amount)}</dd>
            </div>
            <div className="px-3 py-2">
              <dt className="sr-only">Hàng trong đơn</dt>
              <dd>
                {seller
                  ? 'Số lượng trả về được bán tiếp; phần còn lại ghi là hàng hư hỏng.'
                  : 'Hàng trong đơn được trả về để người khác mua.'}
              </dd>
            </div>
            <div className="px-3 py-2">
              <dt className="sr-only">Hoàn tiền</dt>
              <dd>{refundNote(order)}</dd>
            </div>
          </dl>

          {seller && (
            <fieldset className="space-y-2">
              <legend className="mb-1.5 text-[14px] font-medium">
                Số lượng trả về hàng còn bán
              </legend>
              <ul className="max-h-[min(320px,40vh)] divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                {order.lines.map((line) => {
                  const back = restock[line.id] ?? line.quantity;
                  const bad = line.quantity - back;
                  return (
                    <li
                      key={line.id}
                      className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium" title={line.name}>
                          {line.name}
                        </p>
                        <p className="text-[12.5px] text-[var(--text-secondary)]">
                          Đã đặt {line.quantity}
                          {bad > 0 && (
                            <span className="text-[var(--status-danger-fg)]"> · Hư hỏng {bad}</span>
                          )}
                        </p>
                        {lineError?.id === line.id && (
                          <p role="alert" className="text-[12.5px] text-[var(--status-danger-fg)]">
                            {lineError.message}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <NumberField
                          label="Trả về"
                          size="md"
                          min={0}
                          max={line.quantity}
                          value={back}
                          limitHint={false}
                          onValueChange={(v) => {
                            setRestock((r) => ({ ...r, [line.id]: v }));
                            setLineError(null);
                          }}
                          locale="vi-VN"
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              {damaged > 0 && (
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {damaged} sản phẩm hư hỏng không được bán lại và được ghi vào lịch sử đơn.
                </p>
              )}
            </fieldset>
          )}

          <Textarea
            ref={reasonBox}
            label={seller ? 'Lý do hủy' : 'Lý do hủy (không bắt buộc)'}
            value={reason}
            rows={3}
            maxLength={REASON_MAX}
            placeholder={
              seller
                ? 'Ví dụ: Hàng bị nứt khi đóng gói, hết nguyên liệu mây'
                : 'Ví dụ: Tôi muốn đổi sang mẫu khác'
            }
            description={`${seller ? 'Từ' : 'Nếu nhập, từ'} ${REASON_MIN} đến ${REASON_MAX} ký tự · ${reason.trim().length}/${REASON_MAX}`}
            error={reasonError || undefined}
            onChange={(e) => (setReason(e.target.value), setReasonError(''))}
          />
          {!seller && order.state === 'PENDING_CONFIRM' && (
            <Alert tone="info" title="Xưởng sẽ được báo đơn đã hủy." />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              Đóng
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void submit()}>
              Xác nhận hủy
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
