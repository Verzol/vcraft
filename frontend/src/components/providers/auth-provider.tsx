'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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
}

interface AuthContextValue {
  user: CurrentUserProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  /** Forgets the user without calling the API, e.g. when the session has expired. */
  clear: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refresh: async () => {},
  clear: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CurrentUserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const profile = await apiFetch<CurrentUserProfile>('/me');
      setUser(profile);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(() => setUser(null), []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ user, loading, refresh, clear }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
