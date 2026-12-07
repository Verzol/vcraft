'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api-client';

export type AccountType = 'BUYER' | 'ARTISAN' | 'ADMIN' | 'SUPER_ADMIN';
export type PermissionGroup =
  | 'MODERATION_CATALOG'
  | 'NEWS'
  | 'TRANSACTION_MONITORING';
export type ApplicationStatus = 'PENDING' | 'NEEDS_REVISION' | 'APPROVED' | 'REJECTED';

export interface CurrentUserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  accountType: AccountType;
  adminStatus: 'ACTIVE' | 'LOCKED' | null;
  adminGrants: PermissionGroup[];
  shopId: string | null;
  /** Latest submitted seller application; null when none was sent (UC-04 Alt-04, Alt-05). */
  sellerApplicationStatus: ApplicationStatus | null;
  /** A seller application draft exists but was never sent (UC-01 BR-7: "Tiếp tục hồ sơ"). */
  hasSellerDraft: boolean;
}

interface AuthContextValue {
  user: CurrentUserProfile | null;
  loading: boolean;
  /** True briefly right after user-initiated sign-out so AreaGate does not race `router.replace('/')`. */
  signingOut: boolean;
  refresh: () => Promise<CurrentUserProfile | null>;
  /** Forgets the user without calling the API, e.g. when the session has expired or after logout. */
  clear: (options?: { signingOut?: boolean }) => void;
}

const AUTH_SYNC_STORAGE_KEY = 'vcraft_auth_sync';
const FOCUS_REFRESH_THROTTLE_MS = 2000;

/** Broadcasts a sign-in or sign-out to other open tabs so their guards re-validate immediately. */
export function notifyAuthChanged(): void {
  try {
    window.localStorage.setItem(AUTH_SYNC_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors in private/restricted browsing contexts.
  }
}

/** Loads the signed-in profile; null for guests or on any error. */
async function fetchProfile(): Promise<CurrentUserProfile | null> {
  try {
    return await apiFetch<CurrentUserProfile>('/me');
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  signingOut: false,
  refresh: async () => null,
  clear: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CurrentUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const lastFetchedAt = useRef(0);
  const signOutTimerRef = useRef<number | null>(null);

  const refresh = useCallback(async (): Promise<CurrentUserProfile | null> => {
    lastFetchedAt.current = Date.now();
    setSigningOut(false);
    const profile = await fetchProfile();
    setUser(profile);
    setLoading(false);
    return profile;
  }, []);

  const clear = useCallback((options?: { signingOut?: boolean }) => {
    if (options?.signingOut) {
      setSigningOut(true);
      if (signOutTimerRef.current) window.clearTimeout(signOutTimerRef.current);
      signOutTimerRef.current = window.setTimeout(() => setSigningOut(false), 1500);
    }
    setUser(null);
    notifyAuthChanged();
  }, []);

  useEffect(() => {
    return () => {
      if (signOutTimerRef.current) window.clearTimeout(signOutTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    lastFetchedAt.current = Date.now();
    void fetchProfile().then((profile) => {
      if (!active) return;
      setUser(profile);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchedAt.current < FOCUS_REFRESH_THROTTLE_MS) return;
      void refresh();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === AUTH_SYNC_STORAGE_KEY) void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ user, loading, signingOut, refresh, clear }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
