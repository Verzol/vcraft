'use client';

import type { LucideIcon } from 'lucide-react';
import { Heart, LogIn, MessageSquareQuote, Package, ShieldCheck, Store, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { UserMenu, type UserMenuItem } from '@/components/arc/user-menu/user-menu';
import { useAuth, type AccountType, type CurrentUserProfile } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api-client';
import { buildAreaUrl } from '@/lib/area-url';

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

/** Shortcuts depend on what the account can do (BR-8: one account, several areas). */
function shortcutsFor(user: CurrentUserProfile): Shortcut[] {
  const isAdmin = user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN';
  if (isAdmin) {
    return [
      { label: 'Trang quản trị', href: buildAreaUrl('ADMIN'), icon: ShieldCheck },
      { label: 'Tài khoản của tôi', href: '/account', icon: UserRound },
    ];
  }
  return [
    ...(user.shopId ? [{ label: 'Kênh Xưởng', href: '/seller', icon: Store }] : []),
    { label: 'Đơn mua của tôi', href: '/orders', icon: Package },
    { label: 'Yêu cầu báo giá', href: '/rfqs', icon: MessageSquareQuote },
    { label: 'Sản phẩm yêu thích', href: '/wishlist', icon: Heart },
    { label: 'Tài khoản của tôi', href: '/account', icon: UserRound },
  ];
}

/** A shortcut is "current" when the page is inside its area (`/seller/products` → Kênh Xưởng). */
function isCurrent(href: string, pathname: string): boolean {
  if (href.includes('?') || href.startsWith('http')) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Account menu: Arc `UserMenu` in the vCraft skin (look A · Gọn — 44px trigger, 272px panel,
 * 40px rows). On phones it opens as a bottom sheet. `showName` adds the name beside the avatar
 * (portals); the storefront header keeps it off.
 * Owner of the real login flow: Giang Tuấn Minh (UC-04, UC-05).
 */
export function AccountMenu({ showName = false }: { showName?: boolean }) {
  const { user, loading, refresh } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToastStack();

  if (loading) {
    return <span aria-hidden="true" className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-[var(--bg-subtle)]" />;
  }

  if (!user) {
    const loginHref = process.env.NODE_ENV === 'production' ? '/login' : '/dev/login';
    return (
      <Link
        href={loginHref}
        className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-4 text-[14.5px] font-medium text-[var(--text-primary)] shadow-[var(--shadow-xs)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--brand-bamboo)]"
      >
        <LogIn className="h-[18px] w-[18px]" strokeWidth={1.6} />
        <span className="hidden sm:inline">Đăng nhập</span>
      </Link>
    );
  }

  const items: UserMenuItem[] = shortcutsFor(user).map(({ label, href, icon: Icon }) => ({
    label,
    icon: <Icon strokeWidth={1.75} />,
    current: isCurrent(href, pathname),
    onSelect: () => (href.startsWith('http') ? window.location.assign(href) : router.push(href)),
  }));

  // UserMenu keeps the menu open with a spinner on "Đăng xuất" until this settles.
  async function signOut() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
      await refresh();
      router.push('/');
      toast({ type: 'success', title: 'Đã đăng xuất' });
    } catch {
      toast({ type: 'error', title: 'Chưa đăng xuất được', description: 'Kiểm tra kết nối rồi thử lại.' });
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
