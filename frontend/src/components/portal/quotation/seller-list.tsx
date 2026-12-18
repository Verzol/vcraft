'use client';

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { SearchField } from '@/components/arc/search-field/search-field';
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs';
import { formatVnd } from '@/lib/catalog-data';
import { PAYMENT_STATE_LABEL } from '@/lib/checkout';
import { formatDate } from '@/lib/orders';
import { heading, linkStyle, LoadFeedback, ResponseBadges } from './quotation-ui';
import {
  invitationPath,
  orderLabels,
  orderPath,
  responseLabels,
  sourceLabels,
  useClock,
  useSellerData,
  type Invitation,
  type OrderSummary,
} from './seller-quotation';

type Page = {
  items: (Invitation | OrderSummary)[];
  page: number;
  total: number;
  totalPages: number;
};

const rowStyle =
  'grid min-w-0 gap-2 px-4 py-4 text-[14px] transition-colors hover:bg-[var(--bg-warm-tint)] sm:px-5 lg:grid-cols-[1.2fr_1fr_1.4fr_auto] lg:items-center lg:gap-4';
const muted = 'mt-1 text-[13px] text-[var(--text-muted)]';

function InvitationRow({ item, now }: { item: Invitation; now: number }) {
  const { rfq } = item;
  return (
    <Link className={rowStyle} href={`${invitationPath}/${item.id}`}>
      <div>
        <strong>{rfq.code}</strong>
        <p className={muted}>{sourceLabels[rfq.source]}</p>
      </div>
      <div>
        <span>
          {rfq.quantity.toLocaleString('vi-VN')} {rfq.unit}
        </span>
        <p className={muted}>Hạn {formatDate(rfq.deadline)}</p>
      </div>
      <ResponseBadges item={item} now={now} />
      <ChevronRight size={18} aria-hidden className="hidden lg:block" />
    </Link>
  );
}

function OrderRow({ item }: { item: OrderSummary }) {
  return (
    <Link className={rowStyle} href={`${orderPath}/${item.id}`}>
      <div>
        <strong>{item.code}</strong>
        <p className={muted}>{formatDate(item.createdAt)}</p>
      </div>
      <div>
        <span>
          {item.quantity.toLocaleString('vi-VN')} {item.unit}
        </span>
        <p className={muted}>{item.rfqCode}</p>
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={item.state === 'CANCELLED' ? 'danger' : 'info'}>
            {orderLabels[item.state]}
          </Badge>
          <Badge tone={item.paymentState === 'PAID' ? 'success' : 'neutral'}>
            {PAYMENT_STATE_LABEL[item.paymentState]}
          </Badge>
        </div>
        <p className="mt-2 font-medium tabular-nums">{formatVnd(item.amount)}</p>
      </div>
      <ChevronRight size={18} aria-hidden className="hidden lg:block" />
    </Link>
  );
}

export function SellerList({ kind }: { kind: 'invitations' | 'custom-orders' }) {
  const orders = kind === 'custom-orders';
  const tabs = orders
    ? { ALL: 'Tất cả', ...orderLabels }
    : { ...responseLabels, CLOSED: 'Đã đóng' };
  const [tab, setTab] = useState(orders ? 'ALL' : 'PENDING');
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const now = useClock();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQ(query.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const params = new URLSearchParams({ tab, page: String(page) });
  if (q) params.set('q', q);
  if (orders) params.set('role', 'seller');
  const result = useSellerData<Page>(`${orders ? '/custom-orders' : invitationPath}?${params}`);
  const { data, loading } = result;
  const searchLabel = orders ? 'Tìm theo mã đơn' : 'Tìm theo mã yêu cầu';
  return (
    <div className="mx-auto max-w-[1040px] space-y-4 text-sm text-[var(--text-primary)] [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className={heading}>{orders ? 'Đơn đặt riêng' : 'Yêu cầu báo giá'}</h1>
        <Link className={linkStyle} href={orders ? invitationPath : orderPath}>
          {orders ? 'Yêu cầu báo giá' : 'Đơn đặt riêng'} <ArrowRight size={16} aria-hidden />
        </Link>
      </header>
      <div className="grid min-w-0 items-center gap-3 xl:grid-cols-[minmax(0,1fr)_255px]">
        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value);
            setPage(1);
          }}
          className="min-w-0"
        >
          <TabsList aria-label={orders ? 'Trạng thái đơn' : 'Phản hồi của xưởng'}>
            {Object.entries(tabs).map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="[&_label]:sr-only">
          <SearchField
            label={searchLabel}
            placeholder={searchLabel}
            value={query}
            maxLength={20}
            onValueChange={setQuery}
          />
        </div>
      </div>
      {!data ? (
        <LoadFeedback {...result} />
      ) : (
        <div aria-busy={loading} className={loading ? 'opacity-55' : ''}>
          <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
            {data.items.length ? (
              data.items.map((item) =>
                'rfq' in item ? (
                  <InvitationRow key={item.id} item={item} now={now} />
                ) : (
                  <OrderRow key={item.id} item={item} />
                ),
              )
            ) : (
              <EmptyState
                icon={orders ? <ClipboardList size={20} /> : <FileSpreadsheet size={20} />}
                title={orders ? 'Chưa có đơn đặt riêng nào' : 'Chưa có yêu cầu nào'}
                description={
                  q
                    ? 'Kiểm tra mã hoặc thử tìm ở trạng thái khác.'
                    : 'Bạn có thể xem ở trạng thái khác.'
                }
                action={
                  q && (
                    <Button variant="secondary" onClick={() => setQuery('')}>
                      Xóa tìm kiếm
                    </Button>
                  )
                }
              />
            )}
          </div>
          {data.totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between gap-2" aria-label="Phân trang">
              <Button
                variant="secondary"
                disabled={loading || page <= 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={16} />
                Trước
              </Button>
              <span aria-live="polite">
                Trang {data.page}/{data.totalPages} · {data.total} mục
              </span>
              <Button
                variant="secondary"
                disabled={loading || page >= data.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Sau
                <ChevronRight size={16} />
              </Button>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
