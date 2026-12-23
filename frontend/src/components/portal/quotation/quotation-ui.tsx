import { ChevronLeft, ShieldAlert } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Timeline } from '@/components/arc/timeline/timeline';
import { LoadingState } from '@/components/layout/loading-state';
import { formatVnd } from '@/lib/catalog-data';
import { formatDate } from '@/lib/orders';
import {
  isUpdatePending,
  responseLabels,
  rfqLabels,
  sourceLabels,
  useClock,
  type HistoryEvent,
  type Invitation,
  type Quote,
  type Recipient,
  type Rfq,
} from './seller-quotation';

export const panel =
  'min-w-0 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-4 sm:p-5';
export const heading =
  'font-display text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]';
export const linkStyle =
  'inline-flex min-h-10 items-center gap-1 font-medium text-[var(--text-primary)] hover:underline';

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link className={linkStyle} href={href}>
      <ChevronLeft size={16} aria-hidden />
      {children}
    </Link>
  );
}

export function LoadFeedback({
  loading,
  denied,
  reload,
}: {
  loading: boolean;
  denied: boolean;
  reload: () => void;
}) {
  if (loading) return <LoadingState size="section" label="Đang tải dữ liệu..." />;
  if (denied)
    return (
      <EmptyState
        icon={<ShieldAlert size={20} />}
        title="Không tìm thấy nội dung này hoặc bạn không có quyền xem."
        description="Kiểm tra lại đường dẫn hoặc quay lại Kênh Xưởng."
        action={
          <Link className={linkStyle} href="/seller">
            Về Kênh Xưởng
          </Link>
        }
      />
    );
  return (
    <Alert tone="danger" title="Chưa tải được dữ liệu. Vui lòng thử lại.">
      <Button variant="secondary" onClick={reload}>
        Thử lại
      </Button>
    </Alert>
  );
}

export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[14px]">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <span className="ml-auto text-right font-medium tabular-nums [overflow-wrap:anywhere]">
        {children}
      </span>
    </div>
  );
}

export function ResponseBadges({ item, now }: { item: Invitation; now: number }) {
  const { rfq, status } = item;
  const won = item.quotes?.[0]?.status === 'ACCEPTED';
  const waitingForBuyer =
    rfq.status === 'RECEIVING_QUOTES' &&
    Date.parse(rfq.deadline) <= now &&
    item.quotes[0]?.status === 'VALID' &&
    Date.parse(item.quotes[0].validUntil) > now;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge>{rfq.status === 'ACCEPTED' && !won ? 'Đã đóng' : rfqLabels[rfq.status]}</Badge>
      <Badge tone={status === 'QUOTED' ? 'success' : status === 'PENDING' ? 'info' : 'neutral'}>
        {responseLabels[status]}
      </Badge>
      {isUpdatePending(item, now) && (
        <Badge tone="warning" dot>
          Cần cập nhật giá
        </Badge>
      )}
      {waitingForBuyer && <Badge tone="info">Chờ khách lựa chọn</Badge>}
    </div>
  );
}

export function Contact({ recipient }: { recipient: Recipient }) {
  const address = [recipient.addressDetail, recipient.wardName, recipient.provinceName]
    .filter(Boolean)
    .join(', ');
  return (
    <>
      <Fact label="Người nhận">{recipient.fullName}</Fact>
      {recipient.phone && (
        <Fact label="Điện thoại">
          <a href={`tel:${recipient.phone}`}>{recipient.phone}</a>
        </Fact>
      )}
      {address && <Fact label="Địa chỉ">{address}</Fact>}
    </>
  );
}

export function RequestSummary({ rfq, won = false }: { rfq: Rfq; won?: boolean }) {
  const sample = rfq.sampleProductSnapshot;
  const recipient = rfq.recipientSnapshot;
  const destination =
    recipient && !('fullName' in recipient)
      ? [recipient.wardName, recipient.provinceName].filter(Boolean).join(', ')
      : null;
  return (
    <section className={panel}>
      <h2 className="text-base font-semibold">Yêu cầu {rfq.code}</h2>
      <div className="mt-4 space-y-2.5">
        <Fact label="Nguồn">{sourceLabels[rfq.source]}</Fact>
        {rfq.categoryName && <Fact label="Phân loại">{rfq.categoryName}</Fact>}
        <Fact label="Số lượng">
          {rfq.quantity.toLocaleString('vi-VN')} {rfq.unit}
        </Fact>
        {rfq.desiredDate && (
          <Fact label="Ngày cần hàng">
            {new Date(rfq.desiredDate).toLocaleDateString('vi-VN', {
              timeZone: 'Asia/Ho_Chi_Minh',
            })}
          </Fact>
        )}
        <Fact label="Nhận hàng">
          {rfq.deliveryMethod === 'PICKUP' ? 'Nhận tại xưởng' : 'Giao tận nơi'}
        </Fact>
        {destination && <Fact label="Khu vực giao">{destination}</Fact>}
        {won && rfq.orderId && recipient && 'fullName' in recipient && (
          <Contact recipient={recipient} />
        )}
        <Fact label="Hạn báo giá">{formatDate(rfq.deadline)}</Fact>
      </div>
      <div className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-4">
        {sample && (
          <div className="flex items-center gap-3">
            {sample.thumbnailUrl && (
              <Image
                unoptimized
                src={sample.thumbnailUrl}
                alt={sample.name}
                width={64}
                height={64}
                className="size-16 rounded-[var(--radius-sm)] object-cover"
              />
            )}
            <div>
              <span className="text-[var(--text-muted)]">Sản phẩm mẫu</span>
              <p className="font-medium">{sample.name}</p>
            </div>
          </div>
        )}
        <p className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
          {rfq.specifications}
        </p>
        {!!rfq.assets?.length && (
          <div className="flex flex-wrap gap-2">
            {rfq.assets.map((asset, index) => (
              <a key={asset.id} href={asset.url} target="_blank" rel="noopener noreferrer">
                <Image
                  unoptimized
                  src={asset.thumbnailUrl || asset.url}
                  alt={`Ảnh mẫu ${index + 1}`}
                  width={96}
                  height={96}
                  className="size-24 rounded-[var(--radius-sm)] object-cover"
                />
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

const quoteLabels = {
  VALID: 'Còn hiệu lực',
  EXPIRED: 'Hết hiệu lực',
  ACCEPTED: 'Được chấp nhận',
  CLOSED: 'Đã đóng',
};

export function QuoteSummary({ quote, now }: { quote: Quote; now: number }) {
  const status =
    quote.status === 'VALID' && Date.parse(quote.validUntil) <= now ? 'EXPIRED' : quote.status;
  return (
    <div className="space-y-2.5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Báo giá phiên bản {quote.revision}</h3>
        <Badge tone={status === 'VALID' || status === 'ACCEPTED' ? 'success' : 'neutral'}>
          {quoteLabels[status]}
        </Badge>
      </div>
      <Fact label="Đơn giá">{formatVnd(quote.unitPrice)}</Fact>
      <Fact label="Phí giao">{formatVnd(quote.shippingFee)}</Fact>
      <Fact label="Thời gian hoàn thành">{quote.leadTime} ngày</Fact>
      <Fact label="Hiệu lực đến">{formatDate(quote.validUntil)}</Fact>
      {quote.terms && (
        <p className="whitespace-pre-wrap text-[var(--text-secondary)] [overflow-wrap:anywhere]">
          Ghi chú: {quote.terms}
        </p>
      )}
      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
        <Fact label="Tổng giá trị">
          <strong>{formatVnd(quote.amount)}</strong>
        </Fact>
        <Fact label={`Tiền cọc (${quote.depositPercent}%)`}>{formatVnd(quote.depositDue)}</Fact>
        {!!quote.depositPercent && (
          <Fact label="Hạn đặt cọc">{quote.depositDeadlineDays} ngày từ khi chấp nhận</Fact>
        )}
      </div>
    </div>
  );
}

/** Steps that are about money, so the order state alone would not explain them. */
const moneySteps: Record<string, string> = {
  BALANCE_COLLECTED: 'Đã xác nhận thu đủ tiền',
  DEPOSIT_PAID: 'Khách đã đặt cọc',
  DEPOSIT_EXPIRED: 'Tự hủy do quá hạn đặt cọc',
  LATE_PAYMENT: 'Nhận thanh toán sau khi đơn đã hủy',
  REFUNDED: 'Đã hoàn tiền cho khách',
  REFUND_FAILED: 'Hoàn tiền chưa thành công',
};
const actors = { BUYER: 'Người mua', SHOP: 'Xưởng', SELLER: 'Xưởng', SYSTEM: 'Hệ thống' };

export function History({
  events,
  labels,
}: {
  events: HistoryEvent[];
  labels: Record<string, string>;
}) {
  const now = useClock();
  if (!events?.length) return null;
  return (
    <section className={panel}>
      <h2 className="mb-3 text-base font-semibold">Lịch sử trạng thái</h2>
      <Timeline
        label="Lịch sử trạng thái"
        now={now}
        locale="vi-VN"
        timeZone="Asia/Ho_Chi_Minh"
        events={events.map((event) => ({
          id: event.id,
          at: event.occurredAt,
          actor: actors[event.actor],
          title: moneySteps[event.action] ?? labels[event.toState] ?? 'Đã cập nhật',
          meta: formatDate(event.occurredAt),
        }))}
      />
    </section>
  );
}
