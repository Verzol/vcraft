'use client';

import { SessionExpiryWatcher } from '@/components/account/session-expiry-watcher';
import { ToastStack, ToastStackProvider } from '@/components/arc/toast-stack/toast-stack';
import { AuthProvider } from './auth-provider';
import { StorefrontProvider } from './storefront-provider';

/**
 * Everything every page needs: the signed-in user, storefront cart/wishlist state, and toast stack.
 * Show a toast anywhere with `const { toast } = useToastStack()`.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ToastStackProvider duration={2500}>
        <SessionExpiryWatcher />
        <StorefrontProvider>
          {children}
          <ToastStack label="Thông báo nhanh" position="top-right" />
        </StorefrontProvider>
      </ToastStackProvider>
    </AuthProvider>
  );
}
