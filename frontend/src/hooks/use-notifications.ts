'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api-client';
import {
  NOTIFICATION_ERROR_READ_ALL,
  NOTIFICATIONS_CHANGED_EVENT,
  notifyNotificationsChanged,
  type AppNotification,
  type NotificationChange,
  type NotificationListResponse,
  type NotificationsChangedDetail,
  type ReadAllResponse,
  type UnreadCountResponse,
} from '@/lib/notifications';

const POLL_MS = 60_000;
const EMPTY_COUNT = { unread: 0, error: false };
const emptyCount = () => EMPTY_COUNT;

/**
 * One client-side count for the bell, full page and redirect. A request belongs to the
 * mounted session object, not just to an id that may sign in again after signing out.
 */
let activeSession: NotificationSession | null = null;

class NotificationSession {
  subscribers = 0;
  snapshot = EMPTY_COUNT;
  listVersion = 0;
  private countSeq = 0;
  private fetchingCount = false;
  // True only while this pending read still accounts for a decrement in the badge.
  private optimistic = new Map<string, boolean>();

  constructor(readonly userId: string) {}

  private publish(change: NotificationChange) {
    if (this !== activeSession) return;
    notifyNotificationsChanged({ ...change, userId: this.userId });
  }

  private setCount(unread: number, error = false) {
    this.snapshot = { unread, error };
    this.publish({ type: 'count', count: unread, error });
  }

  /** A late poll cannot overwrite a mutation, a retry or a more recent count. */
  async refreshCount(force = false) {
    if (this !== activeSession || (this.fetchingCount && !force)) return;
    const seq = ++this.countSeq;
    this.fetchingCount = true;
    try {
      const res = await apiFetch<UnreadCountResponse>('/me/notifications/unread-count');
      if (this === activeSession && seq === this.countSeq) {
        // A fresh server count supersedes any local deltas, but not the pending row updates.
        for (const id of this.optimistic.keys()) this.optimistic.set(id, false);
        this.setCount(res.count);
      }
    } catch {
      if (this === activeSession && seq === this.countSeq) this.setCount(this.snapshot.unread, true);
    } finally {
      if (seq === this.countSeq) this.fetchingCount = false;
    }
  }

  private invalidate() {
    this.listVersion += 1;
    this.countSeq += 1;
    this.fetchingCount = false;
  }

  select(id: string) {
    if (this !== activeSession || this.optimistic.has(id)) return;
    this.invalidate();
    this.optimistic.set(id, this.snapshot.unread > 0);
    this.setCount(Math.max(0, this.snapshot.unread - 1), this.snapshot.error);
    this.publish({ type: 'read', id, readAt: new Date().toISOString() });
  }

  confirm(id: string, readAt: string) {
    if (this !== activeSession) return;
    this.invalidate();
    this.optimistic.delete(id);
    this.publish({ type: 'read', id, readAt });
    void this.refreshCount();
  }

  recover(id: string) {
    if (this !== activeSession) return;
    this.invalidate();
    // Never undo a successful read-all or mark an already-read direct link as unread.
    const restoreCount = this.optimistic.get(id);
    const failedReadId = this.optimistic.delete(id) ? id : undefined;
    if (restoreCount) this.setCount(this.snapshot.unread + 1, this.snapshot.error);
    this.publish({ type: 'refresh', failedReadId });
    void this.refreshCount();
  }

  readAll() {
    if (this !== activeSession) return;
    this.invalidate();
    this.optimistic.clear();
    this.setCount(0);
    this.publish({ type: 'read-all', readAt: new Date().toISOString() });
  }
}

/** Returning a getter lets async callers reject work after unmount, including a late POST. */
export function useNotificationSession(userId: string | null) {
  const mounted = useRef<NotificationSession | null>(null);
  useLayoutEffect(() => {
    if (!userId) return;
    if (activeSession?.userId !== userId) activeSession = new NotificationSession(userId);
    const session = activeSession;
    mounted.current = session;
    session.subscribers += 1;
    return () => {
      mounted.current = null;
      session.subscribers -= 1;
      if (session.subscribers === 0 && session === activeSession) activeSession = null;
    };
  }, [userId]);

  return useCallback(() => {
    const session = mounted.current;
    return session && session === activeSession && session.userId === userId ? session : null;
  }, [userId]);
}

type FilterTab = 'all' | 'unread';
interface ListState {
  tab: FilterTab;
  items: AppNotification[];
  nextCursor: string | null;
  loading: boolean;
  loadingMore: boolean;
  loaded: boolean;
  markingAll: boolean;
  errorMode: 'reload' | 'more' | null;
}

const INITIAL_STATE: ListState = {
  tab: 'all',
  items: [],
  nextCursor: null,
  loading: false,
  loadingMore: false,
  loaded: false,
  markingAll: false,
  errorMode: null,
};

export function useNotifications(surface: 'panel' | 'page' = 'panel') {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { toast } = useToastStack();
  const current = useNotificationSession(userId);
  const [state, setState] = useState(INITIAL_STATE);
  const [trackedUserId, setTrackedUserId] = useState(userId);
  const request = useRef<AbortController | null>(null);

  // Never paint the previous account's rows, even for a frame during an auth change.
  if (trackedUserId !== userId) {
    setTrackedUserId(userId);
    setState(INITIAL_STATE);
  }

  const subscribe = useCallback((onCount: () => void) => {
    const session = current();
    if (!session) return () => {};
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<NotificationsChangedDetail>).detail;
      if (!detail || detail.userId !== userId || current() !== session) return;
      if (detail.type === 'count') {
        onCount();
      } else if (detail.type === 'read-all') {
        setState((s) => ({
          ...s,
          items: s.tab === 'unread' ? [] : s.items.map((n) => n.readAt ? n : { ...n, readAt: detail.readAt }),
          nextCursor: s.tab === 'unread' ? null : s.nextCursor,
          errorMode: s.tab === 'unread' ? null : s.errorMode,
        }));
      } else if (detail.type === 'read') {
        setState((s) => ({
          ...s,
          items: s.items.map((n) => n.id === detail.id ? { ...n, readAt: detail.readAt } : n),
        }));
      } else if (detail.type === 'refresh' && detail.failedReadId) {
        setState((s) => ({
          ...s,
          items: s.items.map((n) => n.id === detail.failedReadId ? { ...n, readAt: null } : n),
        }));
      }
    };
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
  }, [current, userId]);

  const { unread, error: countError } = useSyncExternalStore(
    subscribe,
    () => activeSession?.userId === userId ? activeSession.snapshot : EMPTY_COUNT,
    emptyCount,
  );

  /**
   * Only a tab switch or a new list request supersedes this loader. A read can change
   * which rows match, so replay the same query on a stale snapshot, retaining ownership
   * of its loading flag. A later tab/request owns its own flags and cursor.
   */
  const load = useCallback(async (tab: FilterTab, cursor: string | null = null) => {
    const session = current();
    if (!session) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const ownsRequest = () => current() === session && request.current === controller;
    const path = surface === 'panel'
      ? '/me/notifications?limit=10'
      : `/me/notifications?limit=20&filter=${tab}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;

    setState((s) => ({
      ...s,
      tab,
      nextCursor: cursor,
      loading: !cursor,
      loadingMore: !!cursor,
      errorMode: null,
    }));

    try {
      while (ownsRequest()) {
        const version = session.listVersion;
        const list = await apiFetch<NotificationListResponse>(path, { signal: controller.signal });
        if (!ownsRequest()) return;
        if (version !== session.listVersion) continue;
        setState((s) => {
          const existing = cursor ? s.items : [];
          const seen = new Set(existing.map((n) => n.id));
          return {
            ...s,
            items: [...existing, ...list.items.filter((n) => !seen.has(n.id))],
            nextCursor: list.hasMore ? list.nextCursor : null,
          };
        });
        return;
      }
    } catch {
      if (ownsRequest()) setState((s) => ({ ...s, errorMode: cursor ? 'more' : 'reload' }));
    } finally {
      if (ownsRequest()) {
        request.current = null;
        setState((s) => ({ ...s, loading: false, loadingMore: false, loaded: true }));
      }
    }
  }, [current, surface]);

  useLayoutEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, [userId]);

  useEffect(() => {
    const session = current();
    if (!session) return;
    if (!session.snapshot.error) void session.refreshCount();
    if (surface === 'page') {
      // Delay the first load until the subscription is active, including in Strict Mode.
      queueMicrotask(() => {
        if (current() === session) void load('all');
      });
      return;
    }
    // Only the bell polls. The open panel's rows do not change on a count refresh (Alt-08).
    const timer = window.setInterval(() => void session.refreshCount(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void session.refreshCount();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [current, load, surface]);

  function loadPanel() {
    const session = current();
    if (session && !session.snapshot.error) void session.refreshCount();
    void load('all');
  }

  function changeTab(value: string) {
    const tab = value === 'unread' ? 'unread' : 'all';
    if (tab !== state.tab) void load(tab);
  }

  function loadMore() {
    if (state.nextCursor && !state.loading && !state.loadingMore) {
      void load(state.tab, state.nextCursor);
    }
  }

  function reload() {
    if (countError) void current()?.refreshCount(true);
    if (state.errorMode === 'more') loadMore();
    else if (state.errorMode === 'reload') void load(state.tab);
  }

  function markReadOptimistic(id: string) {
    const target = state.items.find((item) => item.id === id);
    if (target && !target.readAt) current()?.select(id);
  }

  async function markAllRead() {
    const session = current();
    if (!session || state.markingAll || !state.items.length || !unread) return;
    setState((s) => ({ ...s, markingAll: true }));
    try {
      await apiFetch<ReadAllResponse>('/me/notifications/read-all', { method: 'POST' });
      if (current() === session) session.readAll();
    } catch {
      if (current() === session) toast({ type: 'error', title: NOTIFICATION_ERROR_READ_ALL });
    } finally {
      if (current() === session) setState((s) => ({ ...s, markingAll: false }));
    }
  }

  return {
    ...state,
    unread,
    error: countError || state.errorMode !== null,
    loadPanel,
    reload,
    changeTab,
    loadMore,
    markReadOptimistic,
    markAllRead,
  };
}
