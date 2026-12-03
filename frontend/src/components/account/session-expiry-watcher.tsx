'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { useAuth } from '@/components/providers/auth-provider';
import { SESSION_EXPIRED_EVENT } from '@/lib/api-client';
import { loginHref } from '@/lib/auth-redirect';

/**
 * UC-04 Alt-08: when a signed-in user's session runs out, show ERR-UC04-05 as a toast and go to
 * the login form, keeping the current page as `next`. Guests also get 401 from `/me`; ignored.
 */
export function SessionExpiryWatcher() {
  const { user, clear } = useAuth();
  const { toast } = useToastStack();
  const router = useRouter();
  const pathname = usePathname();
  const signedIn = useRef(user !== null);

  useEffect(() => {
    signedIn.current = user !== null;
  }, [user]);

  useEffect(() => {
    function onExpired() {
      if (!signedIn.current) return;
      signedIn.current = false;
      clear();
      toast({ type: 'error', title: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
      router.push(loginHref(`${pathname}${window.location.search}`));
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [clear, toast, router, pathname]);

  return null;
}
