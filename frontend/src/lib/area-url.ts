export type AppArea = 'BUYER' | 'SELLER' | 'ADMIN';

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') ?? 'http://localhost:3000';
const ADMIN_URL =
  process.env.NEXT_PUBLIC_ADMIN_URL?.replace(/\/$/, '') ?? `${APP_URL}/admin`;
const ADMIN_HOST = process.env.NEXT_PUBLIC_ADMIN_HOST?.trim() || '';

/**
 * Builds the canonical URL for a given area (BUYER storefront, SELLER portal, or ADMIN portal).
 * - In local dev (NEXT_PUBLIC_ADMIN_HOST empty): uses relative paths `/`, `/seller/*`, `/admin/*`.
 * - In production (admin.vcraft.vn): uses `https://admin.vcraft.vn/*` for ADMIN and `https://vcraft.vn/*` for BUYER/SELLER.
 */
export function buildAreaUrl(area: AppArea, path = ''): string {
  const normalized = path ? (path.startsWith('/') ? path : `/${path}`) : '';

  if (area === 'ADMIN') {
    if (ADMIN_HOST) {
      return `${ADMIN_URL}${normalized}`;
    }
    return `/admin${normalized}`;
  }

  const basePath = area === 'SELLER' ? `/seller${normalized}` : normalized || '/';
  return ADMIN_HOST ? `${APP_URL}${basePath}` : basePath;
}
