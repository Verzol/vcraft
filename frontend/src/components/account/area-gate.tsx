'use client';

import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { BrandLockup } from '@/components/brand/brand-mark';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth, type CurrentUserProfile } from '@/components/providers/auth-provider';
import { buildAreaUrl } from '@/lib/area-url';
import {
  ADMIN_SECTIONS,
  canOpenAdminSection,
  defaultHomeFor,
  isAdmin,
  loginHref,
} from '@/lib/auth-redirect';

type Denial = {
  title: string;
  description: string;
  action: { label: string; href: string };
  secondaryAction?: { label: string; href: string };
};

/**
 * UC-04 Alt-04..07 shared route guard: guests go to `/login?next=...`, signed-in users without
 * access see the standard denial page. The API enforces the same rules on every request (BR-2).
 */
function AreaGate({
  deny,
  compact = false,
  redirectWhen,
  children,
}: {
  deny: (user: CurrentUserProfile, pathname: string) => Denial | null;
  compact?: boolean;
  /** Optional smooth redirect for valid users who belong on another host/shell (e.g. Admin on `/account`). */
  redirectWhen?: (user: CurrentUserProfile, pathname: string) => string | null;
  children: ReactNode;
}) {
  const { user, loading, signingOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const redirectTarget = !loading && user && redirectWhen ? redirectWhen(user, pathname) : null;

  useEffect(() => {
    if (loading || signingOut) return;
    if (!user) {
      router.replace(loginHref(`${pathname}${window.location.search}`));
      return;
    }
    if (redirectTarget) {
      if (redirectTarget.startsWith('http')) {
        window.location.assign(redirectTarget);
      } else {
        router.replace(redirectTarget);
      }
    }
  }, [loading, signingOut, user, pathname, router, redirectTarget]);

  if (loading || !user || redirectTarget) {
    return <LoadingState size={compact ? 'section' : 'screen'} />;
  }

  const denial = deny(user, pathname);
  if (!denial) return <>{children}</>;

  const denialCard = (
    <div className="w-full max-w-[520px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
      <EmptyState
        icon={<ShieldAlert size={20} strokeWidth={1.5} />}
        title={denial.title}
        description={denial.description}
        action={
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href={denial.action.href}
              className="inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-4 text-sm font-medium text-[var(--cta-fg)] transition-colors hover:bg-[var(--cta-hover)]"
            >
              {denial.action.label}
            </Link>
            {denial.secondaryAction && (
              <Link
                href={denial.secondaryAction.href}
                className="inline-flex h-10 items-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                {denial.secondaryAction.label}
              </Link>
            )}
          </div>
        }
      />
    </div>
  );

  if (compact) {
    return <div className="flex justify-center px-4 py-14">{denialCard}</div>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)]">
      <header className="border-b border-[var(--border)] bg-[var(--bg-surface)] px-5 py-4">
        <BrandLockup href={buildAreaUrl('BUYER')} />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-16">{denialCard}</main>
    </div>
  );
}

const NO_ACCESS = 'Bạn không có quyền truy cập trang này.'; // ERR-UC04-06

/**
 * Signed-in Storefront pages (`/account`, `/orders`, `/rfqs`, `/become-seller`, `/checkout`).
 * Set `disallowAdmin` on shopping/selling pages (UC-04 BR-6) or `redirectAdminTo` for shared pages.
 */
export function AuthGate({
  disallowAdmin = false,
  redirectAdminTo,
  children,
}: {
  disallowAdmin?: boolean;
  redirectAdminTo?: string;
  children: ReactNode;
}) {
  return (
    <AreaGate
      compact
      redirectWhen={
        redirectAdminTo ? (user) => (isAdmin(user) ? redirectAdminTo : null) : undefined
      }
      deny={(user) => {
        if (disallowAdmin && isAdmin(user)) {
          return {
            title: NO_ACCESS,
            description: 'Tài khoản quản trị không mua và không bán hàng.',
            action: { label: 'Về Trang quản trị', href: defaultHomeFor(user) },
          };
        }
        return null;
      }}
    >
      {children}
    </AreaGate>
  );
}

/** Kênh Xưởng: approved Artisan with a shop (Alt-04 ERR-UC04-03, Alt-05 ERR-UC04-04). */
export function SellerGate({ children }: { children: ReactNode }) {
  return (
    <AreaGate
      deny={(user) => {
        if (user.accountType === 'ARTISAN' && user.shopId) return null;
        if (isAdmin(user)) {
          return {
            title: NO_ACCESS,
            description: 'Tài khoản quản trị không mua và không bán hàng.',
            action: { label: 'Về Trang quản trị', href: defaultHomeFor(user) },
          };
        }
        const status = user.sellerApplicationStatus;
        if (status && status !== 'APPROVED') {
          return {
            title: 'Kênh người bán chỉ mở sau khi hồ sơ bán hàng được duyệt.',
            description: 'Bạn vẫn mua hàng bình thường trong lúc chờ.',
            action: { label: 'Xem trạng thái hồ sơ', href: '/become-seller' },
          };
        }
        return {
          title: 'Tài khoản của bạn chưa có quyền bán hàng. Đăng ký bán hàng để bắt đầu.',
          description: 'Gửi hồ sơ xưởng để Ban quản lý làng nghề duyệt.',
          action: { label: 'Đăng ký bán hàng', href: '/become-seller' },
        };
      }}
    >
      {children}
    </AreaGate>
  );
}

/** Trang quản trị: active Admin, and the permission group of the section opened (Alt-06, UC-34 BR-4). */
export function AdminGate({ children }: { children: ReactNode }) {
  return (
    <AreaGate
      deny={(user, pathname) => {
        const home = { label: 'Về trang chủ', href: buildAreaUrl('BUYER') };
        if (!isAdmin(user) || user.adminStatus !== 'ACTIVE') {
          const sellerLink =
            user.accountType === 'ARTISAN' && user.shopId
              ? { label: 'Về Kênh Xưởng', href: '/seller' }
              : undefined;
          return {
            title: NO_ACCESS,
            description: 'Trang này chỉ dành cho Ban quản lý.',
            action: sellerLink ?? home,
            secondaryAction: sellerLink ? home : undefined,
          };
        }
        // Local paths are /admin/<section>; on the admin host the /admin prefix is not shown.
        const path = pathname.replace(/^\/admin(?=\/|$)/, '');
        const section = ADMIN_SECTIONS.find((s) => path === s.path || path.startsWith(`${s.path}/`));
        if (section && !canOpenAdminSection(user, section.group)) {
          const title =
            section.path === '/admins'
              ? 'Bạn không có quyền thực hiện chức năng quản trị này.' // ERR-UC34-04
              : section.path === '/monitor'
                ? 'Bạn không có quyền truy cập mục Giám sát giao dịch.' // ERR-UC35-04
                : section.path === '/categories'
                  ? 'Bạn không có quyền thực hiện thao tác này.' // ERR-UC12-03
                  : NO_ACCESS;
          return {
            title,
            description: 'Tài khoản của bạn chưa được giao nhóm quyền cho mục này.',
            action: { label: 'Về Trang quản trị', href: defaultHomeFor(user) },
          };
        }
        return null;
      }}
    >
      {children}
    </AreaGate>
  );
}
