'use client';

import type { LucideIcon } from 'lucide-react';
import {
  BellOff,
  CheckCheck,
  FileCheck2,
  MessageSquareQuote,
  Newspaper,
  RefreshCw,
  Ruler,
  ShoppingBag,
  Store,
} from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth } from '@/components/providers/auth-provider';
import { useNotifications } from '@/hooks/use-notifications';
import { cn } from '@/lib/cn';
import {
  AREA_LABEL,
  formatNotificationTime,
  NOTIFICATION_ERROR_LOAD,
  notificationDetailHref,
  type AppNotification,
  type NotificationArea,
  type NotificationTargetType,
} from '@/lib/notifications';

const KIND: Record<NotificationTargetType, { icon: LucideIcon; color: string; bg: string }> = {
  READY_ORDER: {
    icon: ShoppingBag,
    color: 'text-[var(--brand-bamboo)]',
    bg: 'bg-[var(--brand-bamboo-soft)]',
  },
  CUSTOM_ORDER: {
    icon: Ruler,
    color: 'text-[var(--brand-rattan)]',
    bg: 'bg-[var(--brand-rattan-soft)]',
  },
  RFQ: {
    icon: MessageSquareQuote,
    color: 'text-[var(--brand-rattan)]',
    bg: 'bg-[var(--brand-rattan-soft)]',
  },
  APPLICATION: {
    icon: FileCheck2,
    color: 'text-[var(--status-info-fg)]',
    bg: 'bg-[var(--status-info-bg)]',
  },
  SHOP: {
    icon: Store,
    color: 'text-[var(--brand-bamboo)]',
    bg: 'bg-[var(--brand-bamboo-soft)]',
  },
  ARTICLE: {
    icon: Newspaper,
    color: 'text-[var(--text-secondary)]',
    bg: 'bg-[var(--bg-subtle)]',
  },
};

const AREA_TONE: Record<NotificationArea, 'success' | 'warning' | 'info'> = {
  BUYER: 'success',
  SELLER: 'warning',
  ADMIN: 'info',
};

/**
 * UC-29 Alt-01 — Full Notifications page shared by Storefront (`/notifications`) and Admin (`/admin/notifications`).
 * Supports "Tất cả" / "Chưa đọc" tabs, cursor load-more (20/page), direct-link click routing, and API-first read-all.
 */
export function NotificationsPage({ context = 'storefront' }: { context?: 'storefront' | 'admin' }) {
  const { user } = useAuth();
  const {
    tab, items, unread, nextCursor, loaded, loading, loadingMore, markingAll, error,
    changeTab, loadMore, markAllRead, markReadOptimistic, reload,
  } = useNotifications('page');

  const containerClass =
    context === 'storefront'
      ? 'mx-auto w-full max-w-[960px] px-4 py-8 sm:px-6'
      : 'mx-auto w-full max-w-[960px]';

  if (!user) return null;

  const unreadLabel = unread > 99 ? '99+' : String(unread);

  return (
    <div className={containerClass}>
      <section className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)]">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-5 sm:px-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Thông báo
              </h1>
              {unread > 0 && (
                <Badge tone="warning" size="sm" pill>
                  {unreadLabel} chưa đọc
                </Badge>
              )}
            </div>
            <p className="text-[13.5px] text-[var(--text-secondary)]">
              Cập nhật về đơn hàng, báo giá, hồ sơ xưởng và tin tức từ Ban Quản lý.
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={markingAll}
            disabled={items.length === 0 || unread === 0 || markingAll}
            onClick={() => void markAllRead()}
          >
            <CheckCheck className="mr-1.5 h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Đánh dấu tất cả đã đọc
          </Button>
        </header>

        {/* Filter tabs */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-warm-tint)] px-5 py-2.5 sm:px-6">
          <Tabs value={tab} onValueChange={changeTab}>
            <TabsList aria-label="Lọc danh sách thông báo">
              <TabsTrigger value="all">Tất cả</TabsTrigger>
              <TabsTrigger value="unread">
                Chưa đọc
                {unread > 0 && (
                  <span className="ml-1.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--brand-rattan-soft)] px-1.5 text-[11px] font-semibold leading-[18px] text-[var(--brand-rattan)]">
                    {unreadLabel}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6">
          {!loaded ? (
            <LoadingState size="section" label="Đang tải thông báo..." />
          ) : error && items.length === 0 ? (
            <div className="py-4">
              <EmptyState
                icon={<RefreshCw className="h-5 w-5" strokeWidth={1.6} />}
                title={NOTIFICATION_ERROR_LOAD}
                description="Vui lòng kiểm tra kết nối mạng và thử tải lại."
                action={
                  <Button type="button" size="sm" onClick={reload}>
                    Thử lại
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="space-y-4">
              {error && (
                <Alert tone="danger" title={NOTIFICATION_ERROR_LOAD}>
                  <div className="mt-2">
                    <Button type="button" variant="secondary" size="sm" onClick={reload}>
                      Thử lại
                    </Button>
                  </div>
                </Alert>
              )}

              {items.length === 0 ? (
                <div className="py-4">
                  <EmptyState
                    icon={<BellOff className="h-5 w-5" strokeWidth={1.6} />}
                    title={
                      tab === 'unread'
                        ? 'Bạn đã đọc hết thông báo'
                        : 'Bạn chưa có thông báo nào'
                    }
                    description={
                      tab === 'unread'
                        ? 'Khi có thông báo mới, chúng sẽ xuất hiện tại đây.'
                        : 'Khi đơn hàng, báo giá hay hồ sơ xưởng có thay đổi, thông báo sẽ hiện ở đây.'
                    }
                  />
                </div>
              ) : (
                <>
                  <ul
                    className={cn(
                      'divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-opacity duration-150',
                      loading && 'opacity-55',
                    )}
                  >
                    {items.map((n) => (
                      <NotificationListRow
                        key={n.id}
                        notification={n}
                        href={notificationDetailHref(n.id, user)}
                        onSelect={() => markReadOptimistic(n.id)}
                      />
                    ))}
                  </ul>

                  {nextCursor && (
                    <div className="flex justify-center pt-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        loading={loadingMore}
                        disabled={loadingMore || loading}
                        onClick={() => void loadMore()}
                      >
                        Xem thêm
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function NotificationListRow({
  notification,
  href,
  onSelect,
}: {
  notification: AppNotification;
  href: string;
  onSelect: () => void;
}) {
  const kind = KIND[notification.targetType] ?? KIND.ARTICLE;
  const Icon = kind.icon;
  const unread = !notification.readAt;

  return (
    <li>
      <Link
        href={href}
        onClick={onSelect}
        className={cn(
          'flex items-start gap-3.5 px-4 py-4 transition-colors hover:bg-[var(--bg-subtle)]/70 sm:px-5',
          unread && 'bg-[var(--bg-warm-tint)]/75',
        )}
      >
        <span
          className={cn(
            'mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
            kind.bg,
            kind.color,
          )}
          aria-hidden="true"
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} />
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={AREA_TONE[notification.area]} size="sm" outline>
                {AREA_LABEL[notification.area]}
              </Badge>
              <time
                dateTime={notification.createdAt}
                className="text-[12.5px] text-[var(--text-muted)]"
              >
                {formatNotificationTime(notification.createdAt)}
              </time>
            </div>
            {unread && (
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--brand-rattan)]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-[var(--brand-rattan)]"
                />
                Chưa đọc
              </span>
            )}
          </div>

          <p
            className={cn(
              'text-[15px] leading-snug',
              unread
                ? 'font-semibold text-[var(--text-primary)]'
                : 'font-medium text-[var(--text-secondary)]',
            )}
          >
            {notification.title}
          </p>

          <p className="whitespace-pre-line text-[14px] leading-relaxed text-[var(--text-secondary)]">
            {notification.body}
          </p>
        </div>
      </Link>
    </li>
  );
}
