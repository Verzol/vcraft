'use client';

import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { BrandLockup, WeaveMark } from '@/components/brand/brand-mark';
import { AccountMenu } from '@/components/layout/account-menu';
import { NotificationBell } from '@/components/layout/notification-bell';
import { PageEnter } from '@/components/layout/page-enter';
import { cn } from '@/lib/cn';

const SIDEBAR_STORAGE_KEY = 'vcraft_portal_sidebar_collapsed';
const noopSubscribe = () => () => {};
function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export interface PortalNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Only shown when this returns true (e.g. admin permission groups, UC-34 BR-9). */
  visible?: boolean;
}

export interface PortalRouteLabel {
  href: string;
  label: string;
}

function normalizedHrefPath(href: string): string {
  if (!href.startsWith('http')) return href;
  try {
    return new URL(href).pathname;
  } catch {
    return href;
  }
}

/**
 * Layout L5 (docs/design/design-system.md §8) shared by the Seller and Admin portals:
 * collapsible 256px / 68px sidebar on desktop, a scrollable tab row on smaller screens. The active
 * item is marked by the woven strip, the same device as the storefront rim and active tabs.
 */
export function PortalShell({
  area,
  homeHref,
  storefrontHref,
  nav,
  routeLabels = [],
  children,
}: {
  area: string;
  homeHref: string;
  storefrontHref: string;
  nav: PortalNavItem[];
  /** Extra non-sidebar pages (e.g. `/admin/account`) shown in the top breadcrumb. */
  routeLabels?: PortalRouteLabel[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // Server and hydration render expanded; the client then reads the saved choice without a mismatch.
  const storedCollapsed = useSyncExternalStore(noopSubscribe, readSidebarCollapsed, () => false);
  const [overrideCollapsed, setOverrideCollapsed] = useState<boolean | null>(null);
  const collapsed = overrideCollapsed ?? storedCollapsed;

  function toggleSidebar() {
    const next = !collapsed;
    setOverrideCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
  }

  const items = nav.filter((item) => item.visible !== false);
  const homePath = normalizedHrefPath(homeHref);
  const isActive = (href: string) => {
    const target = normalizedHrefPath(href);
    const candidates = target.startsWith('/admin')
      ? [target, target.slice('/admin'.length) || '/']
      : [target];
    if (target === homePath) {
      return candidates.some((c) => pathname === c);
    }
    return candidates.some((c) => pathname === c || pathname.startsWith(`${c}/`));
  };
  const currentItem = items.find((item) => isActive(item.href));
  const currentLabel =
    currentItem && normalizedHrefPath(currentItem.href) !== homePath
      ? currentItem.label
      : routeLabels.find((r) => isActive(r.href))?.label ?? null;

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)]">
      <aside
        className={cn(
          'sticky top-0 z-40 hidden h-screen shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-surface)] transition-[width] duration-200 ease-[var(--ease-calm)] motion-reduce:transition-none lg:flex',
          collapsed ? 'w-[68px]' : 'w-64',
        )}
      >
        <div className="flex h-14 shrink-0 items-center border-b border-[var(--border-subtle)] px-3">
          <Link
            href={homeHref}
            aria-label={collapsed ? `vCraft · ${area}` : undefined}
            className="group relative flex h-11 w-full items-center rounded-[var(--radius-sm)] transition-colors hover:bg-[var(--bg-subtle)]/60"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center">
              <WeaveMark
                size={36}
                className="transition-transform duration-300 ease-[var(--ease-calm)] group-hover:-rotate-6 group-hover:scale-105"
              />
            </span>
            <span
              aria-hidden={collapsed || undefined}
              className={cn(
                'flex flex-col overflow-hidden whitespace-nowrap leading-none transition-[opacity,max-width,margin] duration-200 ease-[var(--ease-calm)] motion-reduce:transition-none',
                collapsed ? 'ml-0 max-w-0 opacity-0' : 'ml-1.5 max-w-[172px] opacity-100',
              )}
            >
              <span className="font-display text-[18px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                vCraft
              </span>
              <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-rattan)]">
                {area}
              </span>
            </span>
            {collapsed && (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-[6px] bg-[var(--text-primary)] px-2.5 py-1 text-[12px] font-medium text-[var(--bg-surface)] opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                vCraft · {area}
              </span>
            )}
          </Link>
        </div>

        <nav aria-label={area} className="flex-1 space-y-1 px-3 py-3">
          {items.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={cn(
                  'group relative flex h-10 items-center rounded-[var(--radius-sm)] px-[13px] text-[14px] transition-colors duration-150',
                  active
                    ? 'bg-[var(--bg-subtle)] font-medium text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="nan-strip-vertical absolute inset-y-2 left-0.5"
                  />
                )}
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
                <span
                  aria-hidden={collapsed || undefined}
                  className={cn(
                    'overflow-hidden whitespace-nowrap transition-[opacity,max-width,margin] duration-200 ease-[var(--ease-calm)] motion-reduce:transition-none',
                    collapsed ? 'ml-0 max-w-0 opacity-0' : 'ml-3 max-w-[180px] opacity-100',
                  )}
                >
                  {item.label}
                </span>
                {collapsed && (
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-[6px] bg-[var(--text-primary)] px-2.5 py-1 text-[12px] font-medium text-[var(--bg-surface)] opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border)] p-3">
          <Link
            href={storefrontHref}
            aria-label={collapsed ? 'Xem trang mua hàng' : undefined}
            className="group relative flex h-10 items-center rounded-[var(--radius-sm)] px-[13px] text-[13.5px] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <ArrowUpRight className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
            <span
              aria-hidden={collapsed || undefined}
              className={cn(
                'overflow-hidden whitespace-nowrap transition-[opacity,max-width,margin] duration-200 ease-[var(--ease-calm)] motion-reduce:transition-none',
                collapsed ? 'ml-0 max-w-0 opacity-0' : 'ml-3 max-w-[180px] opacity-100',
              )}
            >
              Xem trang mua hàng
            </span>
            {collapsed && (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-[6px] bg-[var(--text-primary)] px-2.5 py-1 text-[12px] font-medium text-[var(--bg-surface)] opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                Xem trang mua hàng
              </span>
            )}
          </Link>
        </div>

        <button
          type="button"
          aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
          aria-expanded={!collapsed}
          onClick={toggleSidebar}
          className="group absolute -right-3 top-1/2 z-50 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-muted)] shadow-[var(--shadow-xs)] transition-colors duration-150 hover:border-[var(--brand-bamboo)] hover:bg-[var(--brand-bamboo-soft)] hover:text-[var(--brand-bamboo)]"
        >
          <ChevronLeft
            size={14}
            strokeWidth={2}
            className={cn(
              'transition-transform duration-200 ease-[var(--ease-calm)] motion-reduce:transition-none',
              collapsed && 'rotate-180',
            )}
          />
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-[6px] bg-[var(--text-primary)] px-2.5 py-1 text-[12px] font-medium text-[var(--bg-surface)] opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            {collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          </span>
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-canvas)]/92 backdrop-blur">
          <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="lg:hidden">
              <BrandLockup href={homeHref} area={area} />
            </div>
            <div className="hidden items-center gap-2 text-[13.5px] lg:flex">
              {currentLabel ? (
                <>
                  <Link
                    href={homeHref}
                    className="text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    {area}
                  </Link>
                  <span aria-hidden="true" className="text-[var(--border-strong)]">/</span>
                  <span className="font-medium text-[var(--text-primary)]">{currentLabel}</span>
                </>
              ) : (
                <span className="font-medium text-[var(--text-primary)]">{area}</span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <NotificationBell />
              <span aria-hidden="true" className="h-5 w-px bg-[var(--border)]" />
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
        <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <PageEnter>{children}</PageEnter>
        </main>
      </div>
    </div>
  );
}
