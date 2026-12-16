'use client';

import { BellOff, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth } from '@/components/providers/auth-provider';
import { useNotificationSession } from '@/hooks/use-notifications';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  isNotificationUuid,
  NOTIFICATION_ERROR_LOAD,
  NOTIFICATION_ERROR_NOT_FOUND,
  notificationHref,
  notificationsPageHref,
  type AppNotification,
} from '@/lib/notifications';

type ViewState = 'loading' | 'not-found' | 'error';

/**
 * UC-29 Alt-09 / Alt-10 — Direct notification link (`/notifications/[id]` and `/admin/notifications/[id]`).
 * Validates the UUID before calling the API, loads via `GET /me/notifications/:id`, marks read via
 * `POST /me/notifications/:id/read` (resyncing the bell on Alt-05 failure; halting on 401 ERR-UC04-05),
 * and replaces the route with the target screen.
 */
export function NotificationRedirectPage({
  id,
  context = 'storefront',
}: {
  id: string;
  context?: 'storefront' | 'admin';
}) {
  const { user } = useAuth();
  const router = useRouter();
  const currentUserId = user?.id ?? null;
  const current = useNotificationSession(currentUserId);
  const validUuid = isNotificationUuid(id);
  const [status, setStatus] = useState<ViewState>('loading');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const session = current();
    if (!session || !validUuid) return;
    let active = true;
    const isCurrent = () => active && current() === session;

    const resolveNotification = async () => {
      let item: AppNotification;
      try {
        item = await apiFetch<AppNotification>(`/me/notifications/${encodeURIComponent(id)}`);
      } catch (err) {
        if (!isCurrent()) return;
        if (err instanceof ApiError && err.code === 'ERR-UC04-05') return;
        // Even a failed GET needs to undo the optimistic change made before navigation.
        if (!(err instanceof ApiError && err.status === 401)) session.recover(id);
        setStatus(
          err instanceof ApiError && (err.code === 'ERR-UC29-03' || err.status === 404)
            ? 'not-found'
            : 'error',
        );
        return;
      }

      if (!isCurrent()) return;
      if (item.readAt) {
        session.confirm(item.id, item.readAt);
      } else {
        try {
          const updated = await apiFetch<AppNotification>(
            `/me/notifications/${encodeURIComponent(item.id)}/read`,
            { method: 'POST' },
          );
          if (!isCurrent()) return;
          session.confirm(item.id, updated.readAt ?? new Date().toISOString());
        } catch (err) {
          if (!isCurrent()) return;
          // Alt-10: let SessionExpiryWatcher restore this exact link after login.
          if (err instanceof ApiError && err.code === 'ERR-UC04-05') return;
          session.recover(item.id);
        }
      }

      if (!isCurrent()) return;
      const target = notificationHref(item);
      if (target.startsWith('http')) window.location.replace(target);
      else router.replace(target);
    };

    void resolveNotification();
    return () => {
      active = false;
    };
  }, [current, validUuid, id, retryKey, router]);

  if (!user) {
    return <LoadingState size="section" label="Đang mở thông báo..." />;
  }

  const effectiveStatus: ViewState = !validUuid ? 'not-found' : status;
  if (effectiveStatus === 'loading') {
    return <LoadingState size="section" label="Đang mở thông báo..." />;
  }

  const backHref = notificationsPageHref(user);
  const wrapperClass =
    context === 'storefront'
      ? 'flex justify-center px-4 py-14'
      : 'flex justify-center py-10';

  if (effectiveStatus === 'not-found') {
    return (
      <div className={wrapperClass}>
        <div className="w-full max-w-[520px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)]">
          <EmptyState
            icon={<BellOff className="h-5 w-5" strokeWidth={1.6} />}
            title={NOTIFICATION_ERROR_NOT_FOUND}
            description="Đường dẫn thông báo không hợp lệ hoặc không thuộc tài khoản đang đăng nhập."
            action={
              <Link
                href={backHref}
                className="inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-4 text-sm font-medium text-[var(--cta-fg)] transition-colors hover:bg-[var(--cta-hover)]"
              >
                Về trang Thông báo
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <div className="w-full max-w-[520px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)]">
        <EmptyState
          icon={<RefreshCw className="h-5 w-5" strokeWidth={1.6} />}
          title={NOTIFICATION_ERROR_LOAD}
          description="Vui lòng thử lại hoặc quay về danh sách thông báo."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setStatus('loading');
                  setRetryKey((k) => k + 1);
                }}
              >
                Thử lại
              </Button>
              <Link
                href={backHref}
                className="inline-flex h-9 items-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                Về trang Thông báo
              </Link>
            </div>
          }
        />
      </div>
    </div>
  );
}
