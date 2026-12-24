'use client';

import { Ban } from 'lucide-react';
import { useRef, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { RadioCards } from '@/components/arc/radio-cards/radio-cards';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { ApiError } from '@/lib/api-client';
import { formatVnd } from '@/lib/catalog-data';
import {
  cancelCustomOrder,
  ERR_CANCEL_REASON,
  REASON_MAX,
  REASON_MIN,
  requestCancel,
  resolveCancelRequest,
  withdrawCancelRequest,
  type CustomCancelView,
  type OrderRole,
} from '@/lib/orders';

/** The part of a custom order these controls read; both detail pages (UC-21) have it. */
export interface CancellableCustomOrder extends CustomCancelView {
  id: string;
  code: string;
  state: string;
  paymentState: string;
  depositDue: number;
}

interface Props {
  order: CancellableCustomOrder;
  role: OrderRole;
  /** Reads the order again after every action, done or refused. */
  reload: () => void;
  disabled?: boolean;
}

type Step = 'cancel' | 'request' | 'withdraw' | 'approve' | 'reject';

const DONE: Record<Step, string> = {
  cancel: 'Đã hủy đơn',
  request: 'Đã gửi yêu cầu hủy',
  withdraw: 'Đã rút yêu cầu hủy',
  approve: 'Đã đồng ý hủy đơn',
  reject: 'Đã từ chối yêu cầu hủy',
};

/** Alt-03, Alt-04, Alt-07: cancel the order, or ask the workshop to while it produces. */
export function CustomOrderCancelButton({ order, role, reload, disabled }: Props) {
  const [step, setStep] = useState<Step | null>(null);
  if (!order.canCancel && !order.canRequestCancel) return null;
  return (
    <>
      <Button
        variant="ghost"
        disabled={disabled}
        onClick={() => setStep(order.canCancel ? 'cancel' : 'request')}
      >
        <Ban size={16} strokeWidth={1.75} />
        {order.canCancel ? 'Hủy đơn' : 'Yêu cầu hủy đơn'}
      </Button>
      {step && (
        <StepDialog
          step={step}
          order={order}
          role={role}
          reload={reload}
          onClose={() => setStep(null)}
        />
      )}
    </>
  );
}

/** The pending request with its answers (Alt-04 to Alt-06, Alt-11) and what happens to the deposit. */
export function CustomOrderCancelNotice({ order, role, reload, disabled }: Props) {
  const [step, setStep] = useState<Step | null>(null);
  const request = order.cancelRequest;
  const refund = refundText(order, role);
  const pending = request?.state === 'PENDING_SHOP';
  const kept = request?.state === 'SHOP_APPROVED' && request.depositHandling === 'KEEP';
  return (
    <>
      {pending && (
        <Alert
          tone={role === 'seller' ? 'warning' : 'info'}
          title={
            role === 'seller'
              ? 'Người mua yêu cầu hủy đơn này'
              : 'Đang chờ xưởng phản hồi yêu cầu hủy'
          }
        >
          <span className="block whitespace-pre-wrap">Lý do: {request.reason}</span>
          <span className="mt-3 flex flex-wrap gap-2">
            {role === 'seller' ? (
              <>
                <Button size="sm" disabled={disabled} onClick={() => setStep('approve')}>
                  Đồng ý hủy
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={disabled}
                  onClick={() => setStep('reject')}
                >
                  Từ chối
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={disabled}
                onClick={() => setStep('withdraw')}
              >
                Rút yêu cầu hủy
              </Button>
            )}
          </span>
        </Alert>
      )}
      {role === 'buyer' &&
        request?.state === 'SHOP_REJECTED' &&
        order.state === 'IN_PRODUCTION' && (
          <Alert tone="warning" title="Xưởng từ chối yêu cầu hủy, đơn tiếp tục được sản xuất">
            Lý do: {request.decisionReason}
          </Alert>
        )}
      {kept && (
        <Alert
          tone="info"
          title={
            role === 'buyer'
              ? `Xưởng giữ khoản cọc ${formatVnd(order.depositDue)} để bù nguyên liệu.`
              : `Bạn đã giữ khoản cọc ${formatVnd(order.depositDue)} để bù nguyên liệu.`
          }
        />
      )}
      {refund && <Alert tone={refund.tone} title={refund.text} />}
      {step && (
        <StepDialog
          step={step}
          order={order}
          role={role}
          reload={reload}
          onClose={() => setStep(null)}
        />
      )}
    </>
  );
}

/** Alt-08, Alt-10: ERR-UC33-06 while the refund retries, ERR-UC33-08 once it stopped. */
function refundText(
  order: CancellableCustomOrder,
  role: OrderRole,
): { tone: 'info' | 'success' | 'danger'; text: string } | null {
  if (!order.refund) return null;
  const amount = formatVnd(order.refund.amount);
  const buyer = role === 'buyer';
  switch (order.refund.state) {
    case 'PENDING':
      return {
        tone: 'info',
        text: buyer
          ? `Khoản hoàn ${amount} đang được xử lý. Chúng tôi sẽ cập nhật khi tiền được hoàn.`
          : `Khoản hoàn ${amount} cho người mua đang được xử lý.`,
      };
    case 'SUCCEEDED':
      return {
        tone: 'success',
        text: buyer
          ? `Đã hoàn ${amount} về nguồn thanh toán ban đầu.`
          : `Đã hoàn ${amount} cho người mua.`,
      };
    case 'FAILED':
      return {
        tone: 'danger',
        text: buyer
          ? `Hoàn tiền chưa thành công, vui lòng liên hệ Ban quản lý kèm mã đơn ${order.code}.`
          : `Hoàn ${amount} cho người mua chưa thành công. Ban quản lý làng nghề đang theo dõi khoản này.`,
      };
  }
}

/** Texts of each dialog; `reason` is null when the step does not ask for one. */
function copy(step: Step, order: CancellableCustomOrder, role: OrderRole) {
  const paid = order.paymentState === 'DEPOSIT_PAID';
  const deposit = formatVnd(order.depositDue);
  const refund = paid
    ? `Tiền cọc ${deposit} được hoàn đủ về nguồn thanh toán ban đầu.`
    : 'Đơn chưa đặt cọc nên không có tiền để hoàn.';
  switch (step) {
    case 'cancel':
      return {
        title: `Hủy đơn ${order.code}?`,
        text: `Đơn đã hủy không khôi phục được. ${refund}`,
        reason: { label: 'Lý do hủy', required: role === 'seller' },
        confirm: 'Xác nhận hủy',
        danger: true,
      };
    case 'request':
      return {
        title: `Gửi yêu cầu hủy đơn ${order.code}?`,
        text:
          'Đơn đang được sản xuất nên xưởng là bên quyết định, đơn chưa hủy ngay.' +
          (paid ? ` Nếu đồng ý, xưởng có thể giữ cọc ${deposit} để bù nguyên liệu.` : ''),
        reason: { label: 'Lý do muốn hủy', required: true },
        confirm: 'Gửi yêu cầu hủy',
        danger: false,
      };
    case 'withdraw':
      return {
        title: 'Rút yêu cầu hủy?',
        text: 'Xưởng được báo không cần phản hồi nữa. Đơn tiếp tục được sản xuất.',
        reason: null,
        confirm: 'Rút yêu cầu hủy',
        danger: false,
      };
    case 'approve':
      return {
        title: `Đồng ý hủy đơn ${order.code}?`,
        text: `Đơn đã hủy không khôi phục được.${paid ? '' : ' Đơn không có tiền cọc để xử lý.'}`,
        reason: null,
        confirm: 'Đồng ý hủy đơn',
        danger: true,
      };
    case 'reject':
      return {
        title: 'Từ chối yêu cầu hủy?',
        text: 'Đơn tiếp tục được sản xuất. Người mua sẽ thấy lý do.',
        reason: { label: 'Lý do từ chối', required: true },
        confirm: 'Từ chối yêu cầu',
        danger: false,
      };
  }
}

function StepDialog({
  step,
  order,
  role,
  reload,
  onClose,
}: Props & { step: Step; onClose: () => void }) {
  const { toast } = useToastStack();
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState('');
  const [handling, setHandling] = useState<'KEEP' | 'REFUND'>('KEEP');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const text = copy(step, order, role);
  const choosesDeposit = step === 'approve' && order.paymentState === 'DEPOSIT_PAID';

  const send = (given: string) => {
    const requestId = order.cancelRequest?.id ?? '';
    switch (step) {
      case 'cancel':
        return cancelCustomOrder(order.id, {
          fromState: order.state,
          ...(given ? { reason: given } : {}),
        });
      case 'request':
        return requestCancel(order.id, given);
      case 'withdraw':
        return withdrawCancelRequest(order.id, requestId);
      case 'approve':
        return resolveCancelRequest(order.id, requestId, {
          decision: 'APPROVE',
          ...(choosesDeposit ? { depositHandling: handling } : {}),
        });
      case 'reject':
        return resolveCancelRequest(order.id, requestId, { decision: 'REJECT', reason: given });
    }
  };

  const submit = async () => {
    const given = reason.trim();
    // Alt-15: nothing is sent while the reason is out of range.
    if (
      text.reason &&
      (text.reason.required || given) &&
      (given.length < REASON_MIN || given.length > REASON_MAX)
    ) {
      setProblem('Vui lòng nhập lý do từ 10 đến 500 ký tự.');
      box.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await send(given);
      toast({ type: 'success', title: DONE[step] });
    } catch (err) {
      if (err instanceof ApiError && err.code === ERR_CANCEL_REASON) {
        setProblem(err.message);
        setBusy(false);
        return;
      }
      // Alt-13, Alt-14, Alt-16: the order moved on; say why and show what it is now.
      toast({
        type: 'error',
        title:
          err instanceof ApiError ? err.message : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
        description: err instanceof ApiError ? err.code : undefined,
        duration: 6000,
      });
    }
    setBusy(false);
    onClose();
    reload();
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent title={text.title} description={text.text}>
        <div className="flex flex-col gap-4 pt-1">
          {choosesDeposit && (
            <RadioCards
              aria-label="Cách xử lý tiền cọc"
              required
              disabled={busy}
              layout="list"
              value={handling}
              onValueChange={(value) => setHandling(value === 'REFUND' ? 'REFUND' : 'KEEP')}
              options={[
                {
                  value: 'KEEP',
                  label: 'Giữ cọc',
                  description: `Giữ ${formatVnd(order.depositDue)} để bù nguyên liệu đã dùng.`,
                },
                {
                  value: 'REFUND',
                  label: 'Hoàn cọc',
                  description: `Hoàn đủ ${formatVnd(order.depositDue)} cho người mua.`,
                },
              ]}
            />
          )}
          {text.reason && (
            <Textarea
              ref={box}
              label={text.reason.label + (text.reason.required ? '' : ' (không bắt buộc)')}
              value={reason}
              rows={3}
              maxLength={REASON_MAX}
              disabled={busy}
              description={`${text.reason.required ? 'Từ' : 'Nếu nhập, từ'} ${REASON_MIN} đến ${REASON_MAX} ký tự · ${reason.trim().length}/${REASON_MAX}`}
              error={problem || undefined}
              onChange={(event) => {
                setReason(event.target.value);
                setProblem('');
              }}
            />
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              Đóng
            </Button>
            <Button
              variant={text.danger ? 'danger' : 'primary'}
              loading={busy}
              onClick={() => void submit()}
            >
              {text.confirm}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
