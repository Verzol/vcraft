import type { CurrentUserProfile, PermissionGroup } from '@/components/providers/auth-provider';
import { buildAreaUrl } from './area-url';

/**
 * Admin sections in the fixed order of UC-34 BR-9. `group: null` means Trưởng BQL only.
 * The admin sidebar, the admin gate and the landing page after login all read this list.
 */
export const ADMIN_SECTIONS: { path: string; group: PermissionGroup | null }[] = [
  { path: '/moderation', group: 'MODERATION_CATALOG' }, // UC-02
  { path: '/categories', group: 'MODERATION_CATALOG' }, // UC-12
  { path: '/articles', group: 'NEWS' }, // UC-27
  { path: '/monitor', group: 'TRANSACTION_MONITORING' }, // UC-35
  { path: '/admins', group: null }, // UC-34
  { path: '/demo', group: null }, // demo tool
];

/** Storefront routes that belong strictly to shopping / selling — never Admins (UC-04 BR-6). */
const BUYER_ONLY_PREFIXES = [
  '/orders',
  '/rfqs',
  '/wishlist',
  '/cart',
  '/checkout',
  '/become-seller',
];

export function isAdmin(user: CurrentUserProfile): boolean {
  return user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN';
}

export function canOpenAdminSection(user: CurrentUserProfile, group: PermissionGroup | null): boolean {
  if (user.accountType === 'SUPER_ADMIN') return true;
  return group !== null && user.accountType === 'ADMIN' && user.adminGrants.includes(group);
}

/**
 * Single source of truth for whether `user` is allowed to open `rawPath` (UC-04 BR-6, UC-34 BR-4).
 * Used by `afterLoginPath` so signing in as a different role from an old `?next=` never lands on a 403 wall.
 */
export function canAccessPath(user: CurrentUserProfile, rawPath: string): boolean {
  const pathname = rawPath.split(/[?#]/)[0] || '/';

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (!isAdmin(user) || user.adminStatus !== 'ACTIVE') return false;
    const sub = pathname.replace(/^\/admin(?=\/|$)/, '') || '/';
    if (sub === '/' || sub === '/account') return true;
    const section = ADMIN_SECTIONS.find((s) => sub === s.path || sub.startsWith(`${s.path}/`));
    return section ? canOpenAdminSection(user, section.group) : true;
  }

  if (pathname === '/seller' || pathname.startsWith('/seller/')) {
    return user.accountType === 'ARTISAN' && user.shopId !== null;
  }

  if (BUYER_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return !isAdmin(user);
  }

  return true;
}

/** UC-04 step 6 without a target: storefront for Buyer and Artisan, first permitted admin section for Admin. */
export function defaultHomeFor(user: CurrentUserProfile): string {
  if (!isAdmin(user)) return buildAreaUrl('BUYER');
  const first = ADMIN_SECTIONS.find((section) => canOpenAdminSection(user, section.group));
  return buildAreaUrl('ADMIN', first?.path ?? '');
}

/**
 * UC-04 step 6: go back to `next` only when the signed-in account can actually open it.
 * Otherwise fall back to `defaultHomeFor(user)` so role switches never land on an access-denied screen.
 */
export function afterLoginPath(user: CurrentUserProfile, next: string | null): string {
  if (!next || !canAccessPath(user, next)) return defaultHomeFor(user);
  const adminRoot = next === '/admin' || next === buildAreaUrl('ADMIN');
  if (adminRoot && isAdmin(user)) return defaultHomeFor(user);
  const pathOnly = next.split(/[?#]/)[0];
  if (pathOnly === '/account' && isAdmin(user)) {
    const query = next.includes('?') ? next.slice(next.indexOf('?')) : '';
    return `${buildAreaUrl('ADMIN', '/account')}${query}`;
  }
  return next;
}

/** Keeps `?next=` on this site so the login page cannot be used to send people elsewhere. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null;
  // Never send people back to a sign-in or sign-up form.
  if (/^\/(login|register)(\?|$)/.test(next)) return null;
  return next;
}

/** `/login?next=<here>`, used by the header button, the area gates and session expiry (Alt-07, Alt-08). */
export function loginHref(currentPath?: string): string {
  const next = safeNextPath(currentPath);
  return next && next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login';
}
