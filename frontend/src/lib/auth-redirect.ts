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
];

export function isAdmin(user: CurrentUserProfile): boolean {
  return user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN';
}

export function canOpenAdminSection(user: CurrentUserProfile, group: PermissionGroup | null): boolean {
  if (user.accountType === 'SUPER_ADMIN') return true;
  return group !== null && user.accountType === 'ADMIN' && user.adminGrants.includes(group);
}

/** UC-04 step 6 without a target: storefront for Buyer and Artisan, first permitted admin section for Admin. */
export function defaultHomeFor(user: CurrentUserProfile): string {
  if (!isAdmin(user)) return buildAreaUrl('BUYER');
  const first = ADMIN_SECTIONS.find((section) => canOpenAdminSection(user, section.group));
  return buildAreaUrl('ADMIN', first?.path ?? '');
}

/** UC-04 step 6: back to `next`; the admin root counts as no target (UC-34 BR-9). */
export function afterLoginPath(user: CurrentUserProfile, next: string | null): string {
  const adminRoot = next === '/admin' || next === buildAreaUrl('ADMIN');
  return next && !(adminRoot && isAdmin(user)) ? next : defaultHomeFor(user);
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
