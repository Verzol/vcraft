'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth, type AccountType } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import { demoNotifications, type AppNotification, type NotificationArea } from '@/lib/notifications';

/** UC-29: the bell refreshes every 60 s and whenever the tab becomes visible again. */
const POLL_MS = 60_000;
const PANEL_LIMIT = 10;

/** BR-8: admins see only "Quản trị"; artisans see both buying and selling. */
export function areasFor(accountType: AccountType): NotificationArea[] {
  if (accountType === 'ADMIN' || accountType === 'SUPER_ADMIN') return ['ADMIN'];
  if (accountType === 'ARTISAN') return ['BUYER', 'SELLER'];
  return ['BUYER'];
}

interface State {
  items: AppNotification[];
  unread: number;
  loading: boolean;
  error: boolean;
  /** 'demo' while the UC-29 API is not implemented yet (development only). */
  source: 'api' | 'demo';
}

export function useNotifications() {
  const { user } = useAuth();
  const [state, setState] = useState<State>({ items: [], unread: 0, loading: true, error: false, source: 'api' });
  const demo = useRef(false);

  const load = useCallback(async () => {
    if (!user) return;
    if (demo.current) return; // demo data lives in local state; nothing to refetch
    try {
      const [list, count] = await Promise.all([
        apiFetch<{ items: AppNotification[] }>(`/me/notifications?limit=${PANEL_LIMIT}`),
        apiFetch<{ count?: number; unreadCount?: number }>('/me/notifications/unread-count'),
      ]);
      setState({
        items: list.items,
        unread: count.count ?? count.unreadCount ?? list.items.filter((n) => !n.readAt).length,
        loading: false,
        error: false,
        source: 'api',
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404 && process.env.NODE_ENV !== 'production') {
        demo.current = true;
        const items = demoNotifications(areasFor(user.accountType));
        setState({ items, unread: items.filter((n) => !n.readAt).length, loading: false, error: false, source: 'demo' });
        return;
      }
      setState((s) => ({ ...s, loading: false, error: true }));
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user, load]);

  /** Optimistic: the row turns read at once; the server call is idempotent. */
  const markRead = useCallback(async (id: string) => {
    let changed = false;
    setState((s) => {
      const items = s.items.map((n) => {
        if (n.id !== id || n.readAt) return n;
        changed = true;
        return { ...n, readAt: new Date().toISOString() };
      });
      return changed ? { ...s, items, unread: Math.max(0, s.unread - 1) } : s;
    });
    if (!demo.current) await apiFetch(`/me/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }).catch(() => load());
  }, [load]);

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString();
    setState((s) => ({ ...s, unread: 0, items: s.items.map((n) => (n.readAt ? n : { ...n, readAt: now })) }));
    if (!demo.current) await apiFetch('/me/notifications/read-all', { method: 'POST' }).catch(() => load());
  }, [load]);

  return { ...state, areas: user ? areasFor(user.accountType) : [], reload: load, markRead, markAllRead };
}
