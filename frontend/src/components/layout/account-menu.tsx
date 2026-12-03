'use client';

import type { LucideIcon } from 'lucide-react';
import { Heart, LogIn, MessageSquareQuote, Package, ShieldCheck, Store, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { UserMenu, type UserMenuItem } from '@/components/arc/user-menu/user-menu';
import { useAuth, type AccountType, type CurrentUserProfile } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import { buildAreaUrl } from '@/lib/area-url';
import { AuthMessage } from '@/lib/auth-messages';
import { loginHref } from '@/lib/auth-redirect';

const ROLE_LABEL: Record<AccountType, string> = {
  BUYER: 'Khách mua',
  ARTISAN: 'Nghệ nhân',
  ADMIN: 'Ban quản lý',
  SUPER_ADMIN: 'Trưởng BQL',
};

interface Shortcut {
  label: string;
  href: string;
  icon: LucideIcon;
}

/** Shortcuts depend on what the account can do and which area is open (UC-04 BR-8, UC-05 BR-5). */
function shortcutsFor(user: CurrentUserProfile, pathname: string): Shortcut[] {
  const isAdmin = user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN';
  if (isAdmin) {
    return [
      { label: 'Trang quản trị', href: buildAreaUrl('ADMIN'), icon: ShieldCheck },
      { label: 'Tài khoản của tôi', href: buildAreaUrl('ADMIN', '/account'), icon: UserRound },
    ];
  }
  const inSellerArea = pathname === '/seller' || pathname.startsWith('/seller/');
  const accountHref = user.shopId && inSellerArea ? '/seller/account' : '/account';
  return [
    ...(user.shopId ? [{ label: 'Kênh Xưởng', href: '/seller', icon: Store }] : []),
    { label: 'Đơn mua của tôi', href: '/orders', icon: Package },
    { label: 'Yêu cầu báo giá', href: '/rfqs', icon: MessageSquareQuote },
    { label: 'Sản phẩm yêu thích', href: '/wishlist', icon: Heart },
    { label: 'Tài khoản của tôi', href: accountHref, icon: UserRound },
  ];
}

function normalizePath(href: string): string | null {
  if (href.includes('?')) return null;
  if (href.startsWith('http')) {
    try {
      return new URL(href).pathname;
    } catch {
      return null;
    }
  }
  return href;
}

/** Longest-prefix match so `/admin/account` highlights "Tài khoản của tôi", not "Trang quản trị". */
function activeShortcutHref(shortcuts: Shortcut[], pathname: string): string | null {
  let bestHref: string | null = null;
  let bestLen = -1;
  for (const s of shortcuts) {
    const target = normalizePath(s.href);
    if (!target) continue;
    const candidates = target.startsWith('/admin')
      ? [target, target.slice('/admin'.length) || '/']
      : [target];
    for (const c of candidates) {
      const matched =
        c === '/'
          ? pathname === '/'
          : pathname === c || pathname.startsWith(`${c}/`);
      if (matched && c.length > bestLen) {
        bestLen = c.length;
        bestHref = s.href;
      }
    }
  }
  return bestHref;
}

/**
 * Account menu: Arc `UserMenu` in the vCraft skin (look A · Gọn — 44px trigger, 272px panel,
 * 40px rows). On phones it opens as a bottom sheet. `showName` adds the name beside the avatar
 * (portals); the storefront header keeps it off.
 * Login and logout: UC-04 (`/login`, Alt-09). Owner: Giang Tuấn Minh.
 */
export function AccountMenu({ showName = false }: { showName?: boolean }) {
  const { user, loading, clear } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToastStack();

  if (loading) {
    return <span aria-hidden="true" className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-[var(--bg-subtle)]" />;
  }

  if (!user) {
    // One entry for both (UC-03 step 1, UC-04 step 1): the form switches to sign-up inside AuthCard.
    return (
      <Link
        href={loginHref(pathname)}
        className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-4 text-[14.5px] font-medium text-[var(--text-primary)] shadow-[var(--shadow-xs)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--brand-bamboo)]"
      >
        <LogIn className="h-[18px] w-[18px]" strokeWidth={1.6} />
        <span className="hidden sm:inline">Đăng nhập</span>
      </Link>
    );
  }

  const shortcuts = shortcutsFor(user, pathname);
  const currentHref = activeShortcutHref(shortcuts, pathname);
  const items: UserMenuItem[] = shortcuts.map(({ label, href, icon: Icon }) => ({
    label,
    icon: <Icon strokeWidth={1.75} />,
    current: href === currentHref,
    onSelect: () => (href.startsWith('http') ? window.location.assign(href) : router.push(href)),
  }));

  // UserMenu keeps the menu open with a spinner on "Đăng xuất" until this settles.
  async function signOut() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
      // Mark signingOut so AdminGate/SellerGate yields to our redirect to `/` instead of racing to `/login`.
      clear({ signingOut: true });
      const home = buildAreaUrl('BUYER');
      toast({ type: 'success', title: AuthMessage.signedOut });
      if (home.startsWith('http')) {
        window.location.assign(home);
      } else {
        router.replace(home);
      }
    } catch (err) {
      toast({
        type: 'error',
        title: err instanceof ApiError ? err.message : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
      });
    }
  }

  return (
    <UserMenu
      user={{ name: user.fullName, email: user.email, plan: ROLE_LABEL[user.accountType] }}
      items={items}
      showTheme={false}
      showName={showName}
      onSignOut={signOut}
    />
  );
}
