'use client';

import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { BrandLockup } from '@/components/brand/brand-mark';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { useAuth, type CurrentUserProfile } from '@/components/providers/auth-provider';
import { buildAreaUrl } from '@/lib/area-url';
import {
  ADMIN_SECTIONS,
  canOpenAdminSection,
  defaultHomeFor,
  isAdmin,
  loginHref,
} from '@/lib/auth-redirect';

type Denial = { title: string; description: string; action: { label: string; href: string } };

/**
 * UC-04 Alt-04..07 for the Seller and Admin portals: guests go to the login form with `next`,
 * signed-in users without access see the error page instead of the portal. The API checks the
 * same rules on every request (BR-2); this only decides what to show.
 */
function AreaGate({
  deny,
  children,
}: {
  deny: (user: CurrentUserProfile, pathname: string) => Denial | null;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace(loginHref(`${pathname}${window.location.search}`));
  }, [loading, user, pathname, router]);

  if (loading || !user) {
    return <div aria-busy="true" className="min-h-screen bg-[var(--bg-canvas)]" />;
  }

  const denial = deny(user, pathname);
  if (!denial) return <>{children}</>;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)]">
      <header className="border-b border-[var(--border)] bg-[var(--bg-surface)] px-5 py-4">
        <BrandLockup href={buildAreaUrl('BUYER')} />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-16">
        <div className="w-full max-w-[520px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <EmptyState
            icon={<ShieldAlert size={20} strokeWidth={1.5} />}
            title={denial.title}
            description={denial.description}
            action={
              <Link
                href={denial.action.href}
                className="inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-4 text-sm font-medium text-[var(--cta-fg)]"
              >
                {denial.action.label}
              </Link>
            }
          />
        </div>
      </main>
    </div>
  );
}

const NO_ACCESS = 'Bạn không có quyền truy cập trang này.'; // ERR-UC04-06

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
          return { title: NO_ACCESS, description: 'Trang này chỉ dành cho Ban quản lý.', action: home };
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
