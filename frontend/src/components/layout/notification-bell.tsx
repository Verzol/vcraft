'use client';

import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  Bell,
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
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useNotifications } from '@/hooks/use-notifications';
import { cn } from '@/lib/cn';
import {
  AREA_LABEL,
  DAY_GROUP_LABEL,
  dayGroup,
  formatNotificationTime,
  NOTIFICATION_ERROR_LOAD,
  notificationDetailHref,
  notificationsPageHref,
  truncateNotificationBody,
  type AppNotification,
  type DayGroup,
  type NotificationArea,
  type NotificationTargetType,
} from '@/lib/notifications';
import { CountBubble, IconButton } from './icon-button';

/** One icon per kind of target, coloured by family, so the list can be scanned by shape before reading. */
const KIND: Record<NotificationTargetType, { icon: LucideIcon; color: string }> = {
  READY_ORDER: { icon: ShoppingBag, color: 'text-[var(--brand-bamboo)]' },
  CUSTOM_ORDER: { icon: Ruler, color: 'text-[var(--brand-rattan)]' },
  RFQ: { icon: MessageSquareQuote, color: 'text-[var(--brand-rattan)]' },
  APPLICATION: { icon: FileCheck2, color: 'text-[var(--status-info-fg)]' },
  SHOP: { icon: Store, color: 'text-[var(--brand-bamboo)]' },
  ARTICLE: { icon: Newspaper, color: 'text-[var(--text-secondary)]' },
};

const AREA_TEXT: Record<NotificationArea, string> = {
  BUYER: 'text-[var(--brand-bamboo)]',
  SELLER: 'text-[var(--brand-rattan)]',
  ADMIN: 'text-[var(--status-info-fg)]',
};

/**
 * Notification centre (UC-29) — owner: Hưng Phan.
 * Bell with unread count → 360px panel (BRD Main Flow step 2): header with unread count + "Đọc hết",
 * latest 10 rows grouped by day (each row with kind icon, area label BR-8, ≤ 100-char body preview, time),
 * and "Xem tất cả". Opening the panel never marks anything read; clicking a row goes through `/notifications/{id}`.
 */
export function NotificationBell() {
  const { user } = useAuth();
  const {
    items,
    unread,
    loading,
    loaded,
    error,
    markingAll,
    loadPanel,
    reload,
    markReadOptimistic,
    markAllRead,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [ringKey, setRingKey] = useState(0);
  const lastUnread = useRef(unread);

  // A gentle swing when new notifications arrive (never on first load, never with reduced motion).
  useEffect(() => {
    if (unread > lastUnread.current && !reduced) setRingKey((k) => k + 1);
    lastUnread.current = unread;
  }, [unread, reduced]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !root.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const groups = useMemo(() => {
    const map = new Map<DayGroup, AppNotification[]>();
    for (const n of items) {
      const g = dayGroup(n.createdAt);
      map.set(g, [...(map.get(g) ?? []), n]);
    }
    return [...map.entries()];
  }, [items]);

  const allNotificationsHref = notificationsPageHref(user);
  const unreadBadgeLabel = unread > 99 ? '99+' : String(unread);

  return (
    <div ref={root} className="relative">
      <IconButton
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadPanel();
        }}
        aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(open && 'bg-[var(--bg-hover)] text-[var(--brand-bamboo)]')}
      >
        <motion.span
          key={ringKey}
          className="inline-flex origin-top"
          animate={ringKey ? { rotate: [0, 14, -12, 8, -5, 0] } : undefined}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        >
          <Bell className="h-[18px] w-[18px]" strokeWidth={1.6} />
        </motion.span>
        <CountBubble count={unread} tone="rattan" />
      </IconButton>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Thông báo"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'top right' }}
            className="fixed inset-x-3 top-[76px] z-50 flex max-h-[min(520px,calc(100dvh-96px))] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[360px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-baseline gap-2">
                <h2 className="font-display text-[15px] font-semibold">Thông báo</h2>
                {unread > 0 && (
                  <span className="text-[12.5px] font-medium text-[var(--brand-rattan)]">
                    {unreadBadgeLabel} mới
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={items.length === 0 || unread === 0 || markingAll}
                className="-mr-1.5 inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-[12.5px] font-medium text-[var(--brand-bamboo)] transition-colors hover:bg-[var(--bg-subtle)] disabled:text-[var(--text-muted)] disabled:hover:bg-transparent"
              >
                <CheckCheck className="h-[15px] w-[15px]" strokeWidth={1.75} />
                Đọc hết
              </button>
            </div>

            {/* List */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {loading && !loaded ? (
                <ListSkeleton />
              ) : error && items.length === 0 ? (
                <PanelMessage
                  icon={<RefreshCw className="h-5 w-5" strokeWidth={1.6} />}
                  title={NOTIFICATION_ERROR_LOAD}
                  description="Kiểm tra kết nối mạng rồi thử lại."
                  action={
                    <button
                      type="button"
                      onClick={() => void reload()}
                      className="rounded-full bg-[var(--cta-bg)] px-4 py-2 text-[13px] font-medium text-[var(--cta-fg)] transition-colors hover:bg-[var(--cta-hover)]"
                    >
                      Thử lại
                    </button>
                  }
                />
              ) : (
                <>
                  {error && (
                    <div
                      role="alert"
                      className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--status-danger-fg)]"
                    >
                      <span>{NOTIFICATION_ERROR_LOAD}</span>
                      <button
                        type="button"
                        onClick={() => void reload()}
                        className="shrink-0 font-semibold underline underline-offset-2"
                      >
                        Thử lại
                      </button>
                    </div>
                  )}

                  {items.length === 0 ? (
                    <PanelMessage
                      icon={<BellOff className="h-5 w-5" strokeWidth={1.6} />}
                      title="Bạn chưa có thông báo nào"
                      description="Khi đơn hàng, báo giá hay hồ sơ xưởng có thay đổi, thông báo sẽ hiện ở đây."
                    />
                  ) : (
                    groups.map(([group, rows]) => (
                      <section key={group} aria-label={DAY_GROUP_LABEL[group]}>
                        <h3 className="sticky top-0 z-[1] bg-[var(--bg-surface)]/95 px-4 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)] backdrop-blur">
                          {DAY_GROUP_LABEL[group]}
                        </h3>
                        <ul className="space-y-0.5 px-1.5 pb-1">
                          {rows.map((n) => (
                            <NotificationRow
                              key={n.id}
                              n={n}
                              href={notificationDetailHref(n.id, user)}
                              onOpen={() => {
                                markReadOptimistic(n.id);
                                setOpen(false);
                              }}
                            />
                          ))}
                        </ul>
                      </section>
                    ))
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] px-4 py-2.5">
              <Link
                href={allNotificationsHref}
                onClick={() => setOpen(false)}
                className="group inline-flex items-center gap-1 text-[13px] font-medium text-[var(--brand-bamboo)]"
              >
                Xem tất cả
                <ArrowRight
                  className="h-[15px] w-[15px] transition-transform group-hover:translate-x-0.5"
                  strokeWidth={1.75}
                />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotificationRow({
  n,
  href,
  onOpen,
}: {
  n: AppNotification;
  href: string;
  onOpen: () => void;
}) {
  const kind = KIND[n.targetType] ?? KIND.ARTICLE;
  const Icon = kind.icon;
  const unread = !n.readAt;
  return (
    <li>
      <Link
        href={href}
        onClick={onOpen}
        className="group relative flex gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2.5 transition-colors hover:bg-[var(--bg-subtle)]"
      >
        <Icon
          className={cn('mt-px h-[18px] w-[18px] shrink-0', kind.color)}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-3">
            <span
              className={cn(
                'text-[14px] leading-snug',
                unread
                  ? 'font-semibold text-[var(--text-primary)]'
                  : 'font-medium text-[var(--text-secondary)]',
              )}
            >
              {n.title}
            </span>
            {unread && (
              <span
                aria-label="Chưa đọc"
                className="mt-1.5 h-[7px] w-[7px] shrink-0 rounded-full bg-[var(--brand-rattan)]"
              />
            )}
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-[var(--text-secondary)]">
            {truncateNotificationBody(n.body, 100)}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[var(--text-muted)]">
            <span className={cn('font-semibold', AREA_TEXT[n.area])}>{AREA_LABEL[n.area]}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={n.createdAt}>{formatNotificationTime(n.createdAt)}</time>
          </span>
        </span>
      </Link>
    </li>
  );
}

function PanelMessage({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-9 text-center">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
        {icon}
      </span>
      <p className="mt-2.5 text-[14.5px] font-semibold">{title}</p>
      <p className="mt-1 max-w-[280px] text-[13px] leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-label="Đang tải thông báo" className="space-y-0.5 px-4 py-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-2.5 py-2">
          <span className="h-[18px] w-[18px] shrink-0 animate-pulse rounded bg-[var(--bg-subtle)]" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-2/3 animate-pulse rounded bg-[var(--bg-subtle)]" />
            <span className="block h-3 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
          </span>
        </div>
      ))}
    </div>
  );
}
