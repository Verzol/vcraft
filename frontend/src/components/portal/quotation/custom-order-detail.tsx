'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { RadioCards } from '@/components/arc/radio-cards/radio-cards';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  CustomOrderCancelButton,
  CustomOrderCancelNotice,
} from '@/components/order/custom-order-cancel';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatVnd } from '@/lib/catalog-data';
import { PAYMENT_STATE_LABEL } from '@/lib/checkout';
import { formatDate } from '@/lib/orders';
import {
  BackLink,
  Contact,
  Fact,
  heading,
  History,
  linkStyle,
  LoadFeedback,
  panel,
  QuoteSummary,
  RequestSummary,
} from './quotation-ui';
import {
  invitationPath,
  orderLabels,
  orderPath,
  useClock,
  useSellerData,
  type CustomOrder,
} from './seller-quotation';

const actionLabels = {
  IN_PRODUCTION: 'Bắt đầu sản xuất',
  SHIPPING: 'Giao hàng',
  DELIVERED: 'Đã giao',
  COLLECT: 'Xác nhận đã thu',
};
type Action = keyof typeof actionLabels;

function nextAction(order: CustomOrder): Action | null {
  switch (order.state) {
    case 'PENDING_PRODUCTION':
      return 'IN_PRODUCTION';
    case 'IN_PRODUCTION':
      return order.deliveryMethod === 'PICKUP' ? 'DELIVERED' : 'SHIPPING';
    case 'SHIPPING':
      return 'DELIVERED';
    case 'DELIVERED':
    case 'COMPLETED':
      return !order.balanceCollectedAt &&
        order.paymentState === (order.depositDue ? 'DEPOSIT_PAID' : 'UNPAID')
        ? 'COLLECT'
        : null;
    default:
      return null;
  }
}

export function CustomOrderDetail({ id }: { id: string }) {
  const result = useSellerData<CustomOrder>(`/custom-orders/${encodeURIComponent(id)}`);
  if (result.loading || !result.data || result.data.role !== 'seller')
    return <LoadFeedback {...result} denied={result.denied || result.data?.role === 'buyer'} />;
  return <OrderView order={result.data} reload={result.reload} deny={result.deny} />;
}

function OrderView({
  order,
  reload,
  deny,
}: {
  order: CustomOrder;
  reload: () => void;
  deny: () => void;
}) {
  const now = useClock();
  const { toast } = useToastStack();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [collected, setCollected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const action = nextAction(order);
  const { recipientSnapshot: recipient, rfq, quote } = order;
  const balance = formatVnd(order.amount - order.depositDue);
  const missingDeposit =
    action === 'IN_PRODUCTION' && order.depositDue > 0 && order.paymentState !== 'DEPOSIT_PAID';
  const confirmation = {
    IN_PRODUCTION:
      'Đơn sẽ chuyển sang Đang sản xuất. Khách có thể theo dõi tiến độ từ trang đơn hàng.',
    SHIPPING: 'Đơn sẽ chuyển sang Đang giao. Khách sẽ nhận được thông báo cùng ghi chú giao hàng.',
    DELIVERED: `Chỉ xác nhận khi đã bàn giao hàng. Xưởng đã thu đủ phần còn lại (${balance}) chưa?`,
    COLLECT: `Chỉ xác nhận nếu xưởng đã thực nhận đủ ${balance}. Trạng thái thanh toán sẽ chuyển thành Đã thanh toán.`,
  };

  async function confirm() {
    if (!action || saving) return;
    if (action === 'DELIVERED' && collected === null) {
      setError('Vui lòng chọn Đã thu hoặc Chưa thu phần còn lại.');
      return;
    }
    const collect = action === 'COLLECT';
    const path = `/custom-orders/${order.id}/${collect ? 'collect-balance' : 'transitions'}`;
    const body = collect
      ? {}
      : {
          state: action,
          shippingNote: action === 'SHIPPING' ? note.trim() || undefined : undefined,
          balanceCollected: action === 'DELIVERED' ? collected === 'yes' : undefined,
        };
    setSaving(true);
    setError('');
    try {
      await apiFetch(path, { method: 'POST', body });
      toast({
        type: 'success',
        title: collect ? 'Đã xác nhận thu đủ tiền' : `Đơn ${order.code}: ${orderLabels[action]}`,
      });
      reload();
    } catch (err) {
      if (err instanceof ApiError && [403, 404].includes(err.status)) return deny();
      const title =
        err instanceof ApiError ? err.message : 'Không thể cập nhật đơn. Vui lòng thử lại.';
      toast({ type: 'error', title, duration: 6000 });
      if (err instanceof ApiError && err.status === 409) reload();
      else setError(title);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 text-sm text-[var(--text-primary)] [overflow-wrap:anywhere]">
      <BackLink href={orderPath}>Đơn đặt riêng</BackLink>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className={heading}>Đơn {order.code}</h1>
        <span className="text-[var(--text-secondary)]">
          Ngày đặt: {formatDate(order.createdAt)}
        </span>
      </header>
      <CustomOrderCancelNotice order={order} role="seller" reload={reload} disabled={saving} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1">
          <section className={panel + ' space-y-3'}>
            <h2 className="text-base font-semibold">Tiến trình đơn hàng</h2>
            <Fact label="Trạng thái đơn">
              <Badge tone={order.state === 'CANCELLED' ? 'danger' : 'info'}>
                {orderLabels[order.state]}
              </Badge>
            </Fact>
            <Fact label="Thanh toán">
              <Badge tone={order.paymentState === 'PAID' ? 'success' : 'neutral'}>
                {PAYMENT_STATE_LABEL[order.paymentState]}
              </Badge>
            </Fact>
            <Fact label="Tổng giá trị">{formatVnd(order.amount)}</Fact>
            <Fact label="Tiền cọc">{formatVnd(order.depositDue)}</Fact>
            {order.depositDueAt && (
              <Fact label="Hạn đặt cọc">{formatDate(order.depositDueAt)}</Fact>
            )}
            <Fact label="Phần còn lại sau cọc">{balance}</Fact>
            {order.balanceCollectedAt && (
              <Fact label="Đã thu đủ lúc">{formatDate(order.balanceCollectedAt)}</Fact>
            )}
            {missingDeposit && (
              <Alert
                tone="warning"
                title="Khách chưa thanh toán tiền cọc nên chưa thể bắt đầu sản xuất."
              >
                <Button variant="secondary" onClick={reload}>
                  Kiểm tra lại
                </Button>
              </Alert>
            )}
            {order.state === 'DELIVERED' && (
              <p className="text-[var(--text-secondary)]">
                Đang chờ khách xác nhận. Đơn tự hoàn tất sau 7 ngày kể từ khi giao.
              </p>
            )}
            {action === 'COLLECT' && (
              <p className="text-[var(--text-secondary)]">Xưởng chưa xác nhận thu phần còn lại.</p>
            )}
            {action && (
              <Button
                className="w-full"
                disabled={missingDeposit}
                onClick={() => {
                  setCollected(null);
                  setOpen(true);
                }}
              >
                {actionLabels[action]}
              </Button>
            )}
            <CustomOrderCancelButton
              order={order}
              role="seller"
              reload={reload}
              disabled={saving}
            />
          </section>
        </aside>
        <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
          <section className={panel + ' space-y-3'}>
            <h2 className="text-base font-semibold">Thông tin giao nhận</h2>
            <Fact label="Xưởng">{order.shopName}</Fact>
            {recipient && <Contact recipient={recipient} />}
            <Fact label="Hình thức">
              {order.deliveryMethod === 'PICKUP' ? 'Nhận tại xưởng' : 'Giao tận nơi'}
            </Fact>
            {order.shippingNote && (
              <p className="whitespace-pre-wrap">Ghi chú giao hàng: {order.shippingNote}</p>
            )}
          </section>
          <section className={panel}>
            <h2 className="mb-4 text-base font-semibold">Báo giá đã chấp nhận</h2>
            {quote ? <QuoteSummary quote={quote} now={now} /> : <p>Chưa có bản chụp báo giá.</p>}
          </section>
          {rfq && (
            <>
              <RequestSummary rfq={rfq} />
              <Link href={`${invitationPath}/${rfq.id}`} className={linkStyle}>
                Xem yêu cầu {rfq.code} →
              </Link>
            </>
          )}
          <History events={order.events} labels={orderLabels} />
        </div>
      </div>
      {action && (
        <Dialog
          open={open}
          onOpenChange={(value) => {
            if (!saving) {
              setOpen(value);
              setError('');
            }
          }}
        >
          <DialogContent
            title={`${actionLabels[action]} · ${order.code}`}
            description={confirmation[action]}
          >
            <div className="space-y-4">
              {action === 'SHIPPING' && (
                <Textarea
                  label="Đơn vị vận chuyển hoặc ghi chú giao hàng (không bắt buộc)"
                  disabled={saving}
                  value={note}
                  maxLength={200}
                  rows={3}
                  onChange={(event) => setNote(event.target.value)}
                />
              )}
              {action === 'DELIVERED' && (
                <RadioCards
                  aria-label="Thu phần còn lại"
                  required
                  disabled={saving}
                  layout="list"
                  value={collected}
                  onValueChange={(value) => {
                    setCollected(value);
                    setError('');
                  }}
                  options={[
                    {
                      value: 'yes',
                      label: 'Đã thu',
                      description: 'Đã nhận đủ tiền ngoài hệ thống.',
                    },
                    {
                      value: 'no',
                      label: 'Chưa thu',
                      description: 'Vẫn đánh dấu đã giao. Xác nhận sau khi thu đủ.',
                    },
                  ]}
                />
              )}
              {error && <Alert title={error} tone="danger" />}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => {
                    setOpen(false);
                    setError('');
                  }}
                >
                  Quay lại
                </Button>
                <Button loading={saving} onClick={confirm}>
                  Xác nhận
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
