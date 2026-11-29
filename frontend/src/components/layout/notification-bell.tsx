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
import { useNotifications } from '@/hooks/use-notifications';
import { cn } from '@/lib/cn';
import {
  AREA_LABEL,
  DAY_GROUP_LABEL,
  dayGroup,
  formatNotificationTime,
  notificationHref,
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

type Filter = 'all' | 'unread' | NotificationArea;

/**
 * Notification centre (UC-29) — owner: Hưng Phan.
 * Bell with unread count → 360px panel (look A · Gọn, same as the account menu and dropdowns): latest 10, filters (unread / by area when the account has
 * more than one), grouped by day, each row with kind icon, area label (BR-8), time and target code.
 * Opening the panel does not mark anything read; clicking a row does.
 */
export function NotificationBell() {
  const { items, unread, loading, error, source, areas, reload, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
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
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) {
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

  const visible = useMemo(
    () =>
      items.filter((n) =>
        filter === 'all' ? true : filter === 'unread' ? !n.readAt : n.area === filter,
      ),
    [items, filter],
  );

  const groups = useMemo(() => {
    const map = new Map<DayGroup, AppNotification[]>();
    for (const n of visible) {
      const g = dayGroup(n.createdAt);
      map.set(g, [...(map.get(g) ?? []), n]);
    }
    return [...map.entries()];
  }, [visible]);

  const filters: { value: Filter; label: string; count?: number }[] = [
    { value: 'all', label: 'Tất cả' },
    { value: 'unread', label: 'Chưa đọc', count: unread },
    ...(areas.length > 1 ? areas.map((a) => ({ value: a as Filter, label: AREA_LABEL[a] })) : []),
  ];

  return (
    <div ref={root} className="relative">
      <IconButton
        onClick={() => setOpen((v) => !v)}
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
            <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
              <div className="flex items-baseline gap-2">
                <h2 className="font-display text-[15px] font-semibold">Thông báo</h2>
                {unread > 0 && (
                  <span className="text-[12.5px] font-medium text-[var(--brand-rattan)]">{unread} mới</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={unread === 0}
                className="-mr-1.5 inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-[12.5px] font-medium text-[var(--brand-bamboo)] transition-colors hover:bg-[var(--bg-subtle)] disabled:text-[var(--text-muted)] disabled:hover:bg-transparent"
              >
                <CheckCheck className="h-[15px] w-[15px]" strokeWidth={1.75} />
                Đọc hết
              </button>
            </div>

            {/* Filters */}
            <div role="group" aria-label="Lọc thông báo" className="flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)] px-4 pb-2.5 [scrollbar-width:none]">
              {filters.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    'inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12.5px] transition-colors',
                    filter === f.value
                      ? 'bg-[var(--cta-bg)] font-medium text-[var(--cta-fg)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
                  )}
                >
                  {f.label}
                  {!!f.count && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 text-[11px] font-semibold leading-[18px]',
                        filter === f.value ? 'bg-white/20' : 'bg-[var(--bg-surface)] text-[var(--brand-rattan)]',
                      )}
                    >
                      {f.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* List */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {loading ? (
                <ListSkeleton />
              ) : error ? (
                <PanelMessage
                  icon={<RefreshCw className="h-5 w-5" strokeWidth={1.6} />}
                  title="Chưa tải được thông báo"
                  description="Kiểm tra kết nối mạng rồi thử lại."
                  action={
                    <button
                      type="button"
                      onClick={() => void reload()}
                      className="rounded-full bg-[var(--cta-bg)] px-4 py-2 text-[13px] font-medium text-[var(--cta-fg)]"
                    >
                      Thử lại
                    </button>
                  }
                />
              ) : visible.length === 0 ? (
                <PanelMessage
                  icon={<BellOff className="h-5 w-5" strokeWidth={1.6} />}
                  title={filter === 'unread' ? 'Bạn đã đọc hết thông báo' : 'Chưa có thông báo'}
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
                          onOpen={() => {
                            void markRead(n.id);
                            setOpen(false);
                          }}
                        />
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-4 py-2.5">
              {source === 'demo' ? (
                <span className="text-[11px] text-[var(--text-muted)]">Dữ liệu mẫu · chờ API UC-29</span>
              ) : (
                <span />
              )}
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="group inline-flex items-center gap-1 text-[13px] font-medium text-[var(--brand-bamboo)]"
              >
                Xem tất cả
                <ArrowRight className="h-[15px] w-[15px] transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotificationRow({ n, onOpen }: { n: AppNotification; onOpen: () => void }) {
  const kind = KIND[n.targetType] ?? KIND.ARTICLE;
  const Icon = kind.icon;
  const unread = !n.readAt;
  return (
    <li>
      <Link
        href={notificationHref(n)}
        onClick={onOpen}
        className="group relative flex gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2.5 transition-colors hover:bg-[var(--bg-subtle)]"
      >
        <Icon className={cn('mt-px h-[18px] w-[18px] shrink-0', kind.color)} strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-3">
            <span
              className={cn(
                'text-[14px] leading-snug',
                unread ? 'font-semibold text-[var(--text-primary)]' : 'font-medium text-[var(--text-secondary)]',
              )}
            >
              {n.title}
            </span>
            {unread && (
              <span aria-label="Chưa đọc" className="mt-1.5 h-[7px] w-[7px] shrink-0 rounded-full bg-[var(--brand-rattan)]" />
            )}
          </span>
          <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-[var(--text-secondary)]">{n.body}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[var(--text-muted)]">
            <span className={cn('font-semibold', AREA_TEXT[n.area])}>{AREA_LABEL[n.area]}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={n.createdAt}>{formatNotificationTime(n.createdAt)}</time>
            {n.targetCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-code text-[11px]">{n.targetCode}</span>
              </>
            )}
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
      <p className="mt-1 max-w-[280px] text-[13px] leading-relaxed text-[var(--text-secondary)]">{description}</p>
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
