'use client';

import { ArrowLeft, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  CustomOrderCancelButton,
  CustomOrderCancelNotice,
} from '@/components/order/custom-order-cancel';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api-client';
import { isAdmin } from '@/lib/auth-redirect';
import { formatVnd } from '@/lib/catalog-data';
import { DELIVERY_LABEL, PAYMENT_STATE_LABEL } from '@/lib/checkout';
import { formatDate } from '@/lib/orders';
import { isRfqId } from '@/lib/rfq-links';
import { depositState, labels, type BuyerOrderDetail } from './buyer-model';
import { OrderJournal, JournalDenied } from './order-journal';
import {
  AccessError,
  BuyerArea,
  Confirm,
  Fact,
  heading,
  hint,
  History,
  linkStyle,
  LoadState,
  panel,
  PriceFacts,
  RequestInfo,
  useBuyerAction,
  useBuyerData,
  useClock,
} from './buyer-ui';

interface DetailProps {
  id: string;
  journalOpen: boolean;
  /** Back from the gateway: the result is asked from it, not only read from our side. */
  depositReturn: boolean;
}

export function CustomOrderDetail(props: DetailProps) {
  const { id, journalOpen } = props;
  const { user } = useAuth();
  if (journalOpen && user && isAdmin(user)) return <JournalDenied />;
  return <BuyerArea>{isRfqId(id) ? <OrderPage {...props} /> : <AccessError />}</BuyerArea>;
}

function OrderPage({ id, journalOpen, depositReturn }: DetailProps) {
  const path = '/custom-orders/' + id;
  const router = useRouter();
  const { toast } = useToastStack();
  const {
    data: order,
    error,
    reload,
    loading,
  } = useBuyerData<BuyerOrderDetail>(depositReturn ? path + '/deposit-status' : path);
  const now = useClock();
  const { busy, denied, run } = useBuyerAction(reload);
  const [confirm, setConfirm] = useState(false);
  if (journalOpen && (error?.status === 403 || error?.status === 404 || order?.role === 'seller')) {
    return <JournalDenied />;
  }
  if (denied || (order && order.role !== 'buyer')) return <AccessError />;
  if (!order) return <LoadState error={error} reload={reload} />;
  const deposit = depositState(order, now);
  const payDeposit = () =>
    run(async () => {
      const { payUrl } = await apiFetch<{ payUrl: string | null }>(path + '/deposit-retry', {
        method: 'POST',
        body: {},
      });
      if (payUrl) return window.location.assign(payUrl);
      toast({ type: 'success', title: 'Tiền cọc đã được thanh toán' });
      reload();
    });
  // UC-18 Alt-15: a cancelled order is started again from its request.
  const clone = (rfqId: string) =>
    run(async () => {
      const { id: next } = await apiFetch<{ id: string }>(`/rfqs/${rfqId}/clone`, {
        method: 'POST',
        body: {},
      });
      router.push('/rfqs/' + next);
    });
  const complete = () =>
    run(async () => {
      try {
        await apiFetch(path + '/transitions', { method: 'POST', body: { state: 'COMPLETED' } });
        toast({ type: 'success', title: 'Đã xác nhận nhận hàng' });
        reload();
      } finally {
        setConfirm(false);
      }
    });

  return (
    <>
      <div className="flex flex-wrap justify-between gap-3">
        <Link href="/custom-orders" className={linkStyle}>
          <ArrowLeft size={17} /> Đơn đặt riêng
        </Link>
        <Button variant="ghost" size="sm" disabled={loading || busy} onClick={reload}>
          <RefreshCw size={15} /> Tải lại
        </Button>
      </div>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={hint}>
            {order.shopName} · {formatDate(order.createdAt)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-bold tracking-tight">{order.code}</h1>
            <Badge
              tone={
                order.state === 'COMPLETED'
                  ? 'success'
                  : order.state === 'CANCELLED'
                    ? 'danger'
                    : 'info'
              }
            >
              {labels[order.state]}
            </Badge>
          </div>
        </div>
        {order.state === 'DELIVERED' && (
          <Button disabled={busy || loading} onClick={() => setConfirm(true)}>
            Xác nhận đã nhận
          </Button>
        )}
        <CustomOrderCancelButton
          order={order}
          role="buyer"
          reload={reload}
          disabled={busy || loading}
        />
        {order.state === 'CANCELLED' && order.rfq?.id && (
          <Button
            variant="secondary"
            disabled={busy || loading}
            onClick={() => order.rfq && void clone(order.rfq.id)}
          >
            Tạo yêu cầu mới từ yêu cầu cũ
          </Button>
        )}
      </header>
      <CustomOrderCancelNotice
        order={order}
        role="buyer"
        reload={reload}
        disabled={busy || loading}
      />
      {order.state === 'DELIVERED' && (
        <Alert title="Xưởng đã giao hàng">
          Đơn tự hoàn tất sau 7 ngày kể từ khi xưởng xác nhận đã giao. Xác nhận nhận hàng không thay
          đổi trạng thái thanh toán.
        </Alert>
      )}
      {deposit.waiting && order.depositDueAt && (
        <Alert
          tone="warning"
          title={
            depositReturn && deposit.canPay
              ? 'Chưa thanh toán được tiền cọc. Đơn đã được tạo, bạn có thể thanh toán lại.'
              : deposit.canPay
                ? `Đơn đang chờ bạn đặt cọc ${formatVnd(order.depositDue)}`
                : 'Đã quá hạn đặt cọc, đơn sẽ tự hủy'
          }
        >
          {deposit.canPay && (
            <>
              <span className="block">
                Đặt cọc {formatVnd(order.depositDue)} trước {formatDate(order.depositDueAt)}. Quá
                hạn đơn sẽ tự hủy. Xưởng chỉ bắt đầu sản xuất sau khi bạn đặt cọc.
              </span>
              <Button className="mt-3" size="sm" loading={busy} onClick={payDeposit}>
                {depositReturn ? 'Thanh toán lại' : 'Thanh toán tiền cọc'}
              </Button>
            </>
          )}
        </Alert>
      )}
      {depositReturn && order.paymentState === 'DEPOSIT_PAID' && (
        <Alert tone="success" title={`Đã nhận tiền cọc ${formatVnd(order.depositDue)}`}>
          Xưởng đã được báo và có thể bắt đầu sản xuất.
        </Alert>
      )}
      <nav aria-label="Mục chi tiết đơn" className="flex flex-wrap gap-x-5 gap-y-1">
        <Link
          href={path}
          scroll={false}
          aria-current={!journalOpen ? 'page' : undefined}
          className={linkStyle + ' aria-[current=page]:underline'}
        >
          Thông tin đơn
        </Link>
        <Link
          href={path + '?tab=journal'}
          scroll={false}
          aria-current={journalOpen ? 'page' : undefined}
          className={linkStyle + ' aria-[current=page]:underline'}
        >
          Nhật ký sản xuất
        </Link>
      </nav>
      {journalOpen && <OrderJournal orderId={id} />}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <section className={panel + ' space-y-4'}>
            <h2 className={heading}>Thanh toán và nhận hàng</h2>
            <dl className="space-y-3">
              <Fact name="Thanh toán">
                <Badge tone={order.paymentState === 'PAID' ? 'success' : 'neutral'}>
                  {PAYMENT_STATE_LABEL[order.paymentState]}
                </Badge>
              </Fact>
              <Fact name="Tổng giá trị">{formatVnd(order.amount)}</Fact>
              <Fact name="Tiền cọc">{formatVnd(order.depositDue)}</Fact>
              {order.depositDueAt && (
                <Fact name="Hạn đặt cọc">{formatDate(order.depositDueAt)}</Fact>
              )}
              {order.balanceCollectedAt && (
                <Fact name="Xưởng xác nhận đã thu">{formatDate(order.balanceCollectedAt)}</Fact>
              )}
              <Fact name="Nhận hàng">{DELIVERY_LABEL[order.deliveryMethod]}</Fact>
              {order.deliveryMethod === 'SHOP_DELIVERY' && order.recipientSnapshot && (
                <>
                  <Fact name="Người nhận">
                    {order.recipientSnapshot.fullName} · {order.recipientSnapshot.phone}
                  </Fact>
                  <Fact name="Địa chỉ giao">
                    {[
                      order.recipientSnapshot.addressDetail,
                      order.recipientSnapshot.wardName,
                      order.recipientSnapshot.provinceName,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </Fact>
                </>
              )}
              {order.deliveredAt && <Fact name="Đã giao lúc">{formatDate(order.deliveredAt)}</Fact>}
              {order.shippingNote && <Fact name="Ghi chú giao hàng">{order.shippingNote}</Fact>}
            </dl>
            {order.rfq?.id && (
              <Link href={'/rfqs/' + order.rfq.id} className={linkStyle}>
                Xem yêu cầu {order.rfq.code}
              </Link>
            )}
          </section>
          <History events={order.events} />
        </div>
        <div className="min-w-0 space-y-5">
          {order.quote && (
            <section className={panel + ' space-y-4'}>
              <h2 className={heading}>Báo giá đã chấp nhận · Bản {order.quote.revision}</h2>
              <PriceFacts quote={order.quote} />
            </section>
          )}
          {order.rfq && <RequestInfo rfq={order.rfq} />}
        </div>
      </div>
      {confirm && (
        <Confirm
          title="Bạn đã nhận hàng?"
          description={`Xác nhận đã nhận đủ hàng của đơn ${order.code}. Đơn sẽ chuyển sang Hoàn tất.`}
          confirmLabel="Xác nhận đã nhận"
          busy={busy}
          onClose={() => setConfirm(false)}
          onConfirm={complete}
        />
      )}
    </>
  );
}
