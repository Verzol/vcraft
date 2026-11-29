'use client';

import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BrandLockup } from '@/components/brand/brand-mark';
import { AccountMenu } from '@/components/layout/account-menu';
import { NotificationBell } from '@/components/layout/notification-bell';
import { cn } from '@/lib/cn';

export interface PortalNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Only shown when this returns true (e.g. admin permission groups, UC-34 BR-9). */
  visible?: boolean;
}

/**
 * Layout L5 (docs/design/design-system.md §8) shared by the Seller and Admin portals:
 * 256px sidebar on desktop, a scrollable tab row on smaller screens. The active item is
 * marked by the woven strip, the same device as the storefront rim and active tabs.
 */
export function PortalShell({
  area,
  homeHref,
  storefrontHref,
  nav,
  children,
}: {
  area: string;
  homeHref: string;
  storefrontHref: string;
  nav: PortalNavItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const items = nav.filter((item) => item.visible !== false);
  const isActive = (href: string) =>
    href === homeHref ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)]">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-surface)] lg:flex">
        <div className="px-5 pb-6 pt-5">
          <BrandLockup href={homeHref} area={area} />
        </div>
        <nav aria-label={area} className="flex-1 space-y-0.5 px-3">
          {items.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center gap-3 rounded-[var(--radius-sm)] py-2.5 pl-4 pr-3 text-[14.5px] transition-colors duration-150',
                  active
                    ? 'bg-[var(--bg-subtle)] font-medium text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
                )}
              >
                {active && (
                  <span aria-hidden="true" className="nan-strip-vertical absolute inset-y-2 left-1" />
                )}
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.5} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-[var(--border)] p-3">
          <Link
            href={storefrontHref}
            className="flex items-center justify-between rounded-[var(--radius-sm)] px-3 py-2 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            Xem trang mua hàng
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-surface)]/95 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
            <div className="lg:hidden">
              <BrandLockup href={homeHref} area={area} />
            </div>
            <div className="hidden text-sm text-[var(--text-muted)] lg:block">{area}</div>
            <div className="flex items-center gap-2">
              <NotificationBell />
              <AccountMenu showName />
            </div>
          </div>
          <nav
            aria-label={area}
            className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] lg:hidden"
          >
            {items.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative shrink-0 rounded-[var(--radius-sm)] px-3 py-2 text-sm',
                    active
                      ? 'bg-[var(--bg-subtle)] font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]',
                  )}
                >
                  {item.label}
                  {active && (
                    <span aria-hidden="true" className="nan-strip absolute bottom-0.5 left-1/2 -translate-x-1/2" />
                  )}
                </Link>
              );
            })}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-8 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
