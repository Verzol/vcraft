'use client';

import { ArrowLeft, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Input } from '@/components/arc/input/input';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { apiFetch } from '@/lib/api-client';
import { DELIVERY_LABEL } from '@/lib/checkout';
import { isRfqId } from '@/lib/rfq-links';
import {
  canClone,
  canExtend,
  dayVN,
  labels,
  processing,
  quoteActions,
  requestHint,
  validDeadline,
  type BuyerRfq,
  type Invitation,
} from './buyer-model';
import {
  AccessError,
  Confirm,
  Fact,
  hint,
  History,
  linkStyle,
  LoadState,
  PriceFacts,
  primaryLink,
  RequestInfo,
  useBuyerAction,
  useBuyerData,
  useClock,
} from './buyer-ui';
import { CustomOrder } from './custom-order';
import { QuoteComparison } from './quote-comparison';

export function RfqDetail({ id }: { id: string }) {
  return isRfqId(id) ? <RequestPage id={id} /> : <AccessError />;
}

function RequestPage({ id }: { id: string }) {
  const path = '/rfqs/' + id;
  const router = useRouter();
  const { toast } = useToastStack();
  const { data: rfq, loading, error, reload } = useBuyerData<BuyerRfq>(path);
  const { run, busy, denied } = useBuyerAction(reload);
  const [dialog, setDialog] = useState<'cancel' | 'extend' | Invitation | null>(null);
  const [reason, setReason] = useState('');
  const [deadline, setDeadline] = useState('');
  const [dateProblem, setDateProblem] = useState('');
  const [accepted, setAccepted] = useState(false);
  const acceptKeys = useRef(new Map<string, string>());
  const now = useClock();
  const locked = busy || loading || accepted;
  if (denied) return <AccessError />;
  if (!rfq) return <LoadState error={error} reload={reload} />;
  if (rfq.status === 'DRAFT')
    return loading ? <LoadState reload={reload} /> : <CustomOrder draft={rfq} onSent={reload} />;

  const selected = dialog && typeof dialog === 'object' ? dialog : null;
  const quote = selected?.quotes[0];
  const statusHint = requestHint(rfq, now);

  const accept = () =>
    run(async () => {
      if (!selected || !quote) return;
      if (!quoteActions(rfq, selected, Date.now())?.canAccept) {
        setDialog(null);
        toast({
          type: 'error',
          title: 'Báo giá này đã hết hiệu lực. Bạn có thể yêu cầu xưởng cập nhật giá.',
          description: 'ERR-UC20-01',
        });
        reload();
        return;
      }
      // Retain the key across a lost response. A different revision is a different decision.
      const choice = quote.id + ':' + quote.revision;
      const idempotencyKey = acceptKeys.current.get(choice) ?? crypto.randomUUID();
      acceptKeys.current.set(choice, idempotencyKey);
      try {
        const result = await apiFetch<{
          orderId: string;
          payUrl: string | null;
          paymentError: { code: string; message: string } | null;
        }>(path + '/accept', {
          method: 'POST',
          idempotencyKey,
          body: { quoteId: quote.id, revision: quote.revision },
        });
        setAccepted(true);
        // Step 8: the order exists; the deposit is paid on the gateway's page.
        if (result.payUrl) return window.location.assign(result.payUrl);
        reload();
        if (result.paymentError) {
          const { code, message } = result.paymentError;
          toast({ type: 'error', title: message, description: code, duration: 6000 });
        } else toast({ type: 'success', title: 'Đã tạo đơn đặt riêng' });
        router.push('/custom-orders/' + result.orderId);
      } finally {
        setDialog(null);
      }
    });

  const change = () =>
    run(async () => {
      if (dialog !== 'cancel' && dialog !== 'extend') return;
      if (dialog === 'extend' && !validDeadline(deadline, Date.now())) {
        setDateProblem('Chọn ngày từ ngày mai đến tối đa 30 ngày tới.');
        document.getElementById('rfq-extension')?.focus();
        return;
      }
      try {
        await apiFetch(path + '/' + dialog, {
          method: 'POST',
          body: dialog === 'cancel' ? { cancelReason: reason.trim() || undefined } : { deadline },
        });
        toast({
          type: 'success',
          title: dialog === 'cancel' ? 'Đã hủy yêu cầu' : 'Đã gia hạn yêu cầu',
        });
        reload();
      } finally {
        setDialog(null);
      }
    });

  const clone = () =>
    run(async () => {
      const result = await apiFetch<{ id: string }>(path + '/clone', { method: 'POST', body: {} });
      router.push('/rfqs/' + result.id);
    });
  const requestUpdate = (quoteId: string) =>
    run(async () => {
      await apiFetch(`/quotes/${quoteId}/request-update`, { method: 'POST', body: {} });
      toast({
        type: 'success',
        title: 'Đã yêu cầu cập nhật giá',
        description: 'Xưởng có 3 ngày để trả lời.',
      });
      reload();
    });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/rfqs" className={linkStyle}>
          <ArrowLeft size={17} /> Yêu cầu báo giá của tôi
        </Link>
        <Button type="button" variant="ghost" size="sm" disabled={locked} onClick={reload}>
          <RefreshCw size={15} /> Tải lại
        </Button>
      </div>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className={hint}>Yêu cầu báo giá</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-bold tracking-tight">{rfq.code}</h1>
            <Badge tone={rfq.status === 'ACCEPTED' ? 'success' : 'info'}>
              {labels[rfq.status]}
            </Badge>
          </div>
          {statusHint && <p className={hint + ' mt-2'}>{statusHint}</p>}
          {rfq.cancelReason && <p className={hint + ' mt-2'}>Lý do hủy: {rfq.cancelReason}</p>}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          {processing(rfq.status) && (
            <Button
              type="button"
              variant="secondary"
              disabled={locked}
              onClick={() => setDialog('cancel')}
            >
              Hủy yêu cầu
            </Button>
          )}
          {canExtend(rfq) && (
            <Button type="button" disabled={locked} onClick={() => setDialog('extend')}>
              Gia hạn
            </Button>
          )}
          {canClone(rfq) && (
            <button
              type="button"
              className={linkStyle + ' text-left'}
              disabled={locked}
              onClick={clone}
            >
              Tạo yêu cầu mới từ yêu cầu này
            </button>
          )}
          {rfq.orderId && (
            <Link className={primaryLink} href={'/custom-orders/' + rfq.orderId}>
              Xem đơn đặt riêng
            </Link>
          )}
        </div>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
        <RequestInfo rfq={rfq} />
        <History events={rfq.events} />
      </div>
      <QuoteComparison
        rfq={rfq}
        now={now}
        busy={locked}
        onAccept={setDialog}
        onUpdate={requestUpdate}
      />

      {selected && quote && (
        <Confirm
          title="Chấp nhận báo giá?"
          description={
            'Đơn do một xưởng thực hiện toàn bộ. Các báo giá khác sẽ đóng khi bạn xác nhận.' +
            (quote.depositDue > 0 ? ' Bạn được chuyển sang ZaloPay để đặt cọc.' : '')
          }
          confirmLabel="Xác nhận chấp nhận"
          busy={busy}
          onClose={() => setDialog(null)}
          onConfirm={accept}
        >
          <dl className="mb-4 space-y-2 border-b border-[var(--border)] pb-4">
            <Fact name="Xưởng">{selected.shopName}</Fact>
            <Fact name="Phiên bản">{quote.revision}</Fact>
            <Fact name="Số lượng">
              {rfq.quantity.toLocaleString('vi-VN')} {rfq.unit}
            </Fact>
            <Fact name="Nhận hàng">{DELIVERY_LABEL[rfq.deliveryMethod]}</Fact>
          </dl>
          <PriceFacts quote={quote} />
        </Confirm>
      )}

      {dialog === 'cancel' && (
        <Confirm
          title="Hủy yêu cầu báo giá?"
          description="Mọi báo giá sẽ đóng. Bạn không thể mở lại yêu cầu này. Chỉ xưởng đã báo giá được thông báo lý do."
          confirmLabel="Xác nhận hủy"
          busy={busy}
          danger
          onClose={() => setDialog(null)}
          onConfirm={change}
        >
          <Textarea
            label="Lý do hủy (không bắt buộc)"
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Confirm>
      )}
      {dialog === 'extend' && (
        <Confirm
          title="Gia hạn yêu cầu"
          description="Bạn chỉ có thể gia hạn một lần. Xưởng được phản hồi đến 23:59 ngày đã chọn."
          confirmLabel="Xác nhận gia hạn"
          busy={busy}
          onClose={() => setDialog(null)}
          onConfirm={change}
        >
          <Input
            id="rfq-extension"
            label="Hạn phản hồi mới"
            type="date"
            required
            min={dayVN(now, 1)}
            max={dayVN(now, 30)}
            value={deadline}
            error={dateProblem}
            onChange={(e) => {
              setDeadline(e.target.value);
              setDateProblem('');
            }}
          />
        </Confirm>
      )}
    </>
  );
}
