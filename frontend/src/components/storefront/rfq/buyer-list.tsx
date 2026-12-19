'use client';

import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { ChipGroup } from '@/components/arc/chip-group/chip-group';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { SearchField } from '@/components/arc/search-field/search-field';
import { formatVnd } from '@/lib/catalog-data';
import { PAYMENT_STATE_LABEL } from '@/lib/checkout';
import { formatDate } from '@/lib/orders';
import { labels, requestHint, sourceNames, type BuyerOrder, type BuyerRfq } from './buyer-model';
import {
  heading,
  hint,
  linkStyle,
  LoadState,
  panel,
  primaryLink,
  useBuyerData,
  useClock,
} from './buyer-ui';

const listTabs = {
  rfqs: ['ALL', 'DRAFT', 'PROCESSING', 'ACCEPTED', 'CANCELLED', 'EXPIRED'],
  'custom-orders': [
    'ALL',
    'PENDING_PRODUCTION',
    'IN_PRODUCTION',
    'SHIPPING',
    'DELIVERED',
    'COMPLETED',
    'CANCELLED',
  ],
};

interface PageResult {
  items: (BuyerRfq | BuyerOrder)[];
  total: number;
  page: number;
  totalPages: number;
}

export function BuyerList({ kind }: { kind: keyof typeof listTabs }) {
  const orders = kind === 'custom-orders';
  const [tab, setTab] = useState('ALL');
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const now = useClock();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(text.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text]);
  const params = new URLSearchParams({ tab, page: String(page) });
  if (query) params.set('q', query);
  if (orders) params.set('role', 'buyer');
  const { data, error, loading, reload } = useBuyerData<PageResult>(`/${kind}?${params}`);
  const title = orders ? 'Đơn đặt riêng' : 'Yêu cầu báo giá';
  const filtered = tab !== 'ALL' || !!query;
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-sm font-medium text-[var(--brand-rattan)]">Đặt làm riêng</p>
          <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link className={linkStyle} href={orders ? '/rfqs' : '/custom-orders'}>
            {orders ? 'Yêu cầu báo giá' : 'Đơn đặt riêng'} <ChevronRight size={16} />
          </Link>
          <Link className={primaryLink} href="/rfqs/new">
            <Plus size={17} /> Đặt hàng theo yêu cầu
          </Link>
        </div>
      </header>
      <div className="grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
        <ChipGroup
          multiple={false}
          label="Lọc theo trạng thái"
          value={[tab]}
          options={listTabs[kind].map((value) => ({
            value,
            label:
              value === 'ALL' ? 'Tất cả' : value === 'PROCESSING' ? 'Đang xử lý' : labels[value],
          }))}
          onValueChange={(values) => {
            setTab(values[0] ?? 'ALL');
            setPage(1);
          }}
        />
        <SearchField
          label={orders ? 'Tìm theo mã đơn' : 'Tìm theo mã yêu cầu'}
          value={text}
          onValueChange={setText}
          maxLength={20}
          placeholder={orders ? 'DR-…' : 'YC-…'}
        />
      </div>
      {!data ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <section
          aria-label={title}
          aria-busy={loading}
          inert={loading}
          className={loading ? 'opacity-55' : ''}
        >
          {!data.items.length ? (
            <div className={panel}>
              <EmptyState
                title={
                  filtered
                    ? 'Không có kết quả phù hợp'
                    : orders
                      ? 'Chưa có đơn đặt riêng nào'
                      : 'Chưa có yêu cầu nào'
                }
                description={
                  filtered
                    ? 'Thử đổi trạng thái hoặc tìm mã khác.'
                    : orders
                      ? 'Đơn đặt riêng sẽ xuất hiện khi bạn chấp nhận một báo giá.'
                      : 'Mô tả món bạn cần đặt để các xưởng báo giá.'
                }
                action={
                  <Link href={orders ? '/rfqs' : '/rfqs/new'} className={linkStyle}>
                    {orders ? 'Xem yêu cầu báo giá' : 'Đặt hàng theo yêu cầu'}
                  </Link>
                }
              />
            </div>
          ) : (
            <ul className="space-y-3">
              {data.items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/${kind}/${item.id}`}
                    className={
                      panel +
                      ' flex items-center gap-3 transition-colors hover:border-[var(--brand-bamboo)]'
                    }
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className={heading}>{item.code}</h2>
                        <Badge tone="info">
                          {labels['status' in item ? item.status : item.state]}
                        </Badge>
                        {'status' in item ? (
                          <span className={hint}>{requestHint(item, now)}</span>
                        ) : (
                          <Badge>{PAYMENT_STATE_LABEL[item.paymentState]}</Badge>
                        )}
                      </div>
                      {'status' in item ? (
                        <>
                          <p className="line-clamp-2">{item.specifications || 'Chưa nhập mô tả'}</p>
                          <p className={hint}>
                            {sourceNames[item.source]} · {item.quantity.toLocaleString('vi-VN')}{' '}
                            {item.unit} ·{' '}
                            {item.deadline ? 'Hạn: ' + formatDate(item.deadline) : 'Chưa chọn hạn'}{' '}
                            · {item.quoteCount} báo giá
                          </p>
                        </>
                      ) : (
                        <>
                          <p>
                            {item.shopName} · {formatVnd(item.amount)}
                          </p>
                          <p className={hint}>
                            {item.rfqCode && item.rfqCode + ' · '}
                            {item.quantity != null &&
                              `${item.quantity.toLocaleString('vi-VN')} ${item.unit ?? ''} · `}
                            {formatDate(item.createdAt)}
                          </p>
                        </>
                      )}
                    </div>
                    <ChevronRight className="shrink-0 text-[var(--text-muted)]" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {data.totalPages > 1 && (
            <nav
              aria-label="Chuyển trang"
              className="mt-6 flex flex-wrap items-center justify-center gap-4"
            >
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Trang trước
              </Button>
              <span className={hint}>
                {data.page} / {data.totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={page >= data.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </Button>
            </nav>
          )}
        </section>
      )}
    </>
  );
}
