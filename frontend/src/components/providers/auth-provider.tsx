'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api-client';

export type AccountType = 'BUYER' | 'ARTISAN' | 'ADMIN' | 'SUPER_ADMIN';
export type PermissionGroup =
  | 'MODERATION_CATALOG'
  | 'NEWS'
  | 'TRANSACTION_MONITORING';

export interface CurrentUserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  accountType: AccountType;
  adminStatus: 'ACTIVE' | 'LOCKED' | null;
  adminGrants: PermissionGroup[];
  shopId: string | null;
}

interface AuthContextValue {
  user: CurrentUserProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refresh: async () => {},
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

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ user, loading, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
