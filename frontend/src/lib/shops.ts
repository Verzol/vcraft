import { apiFetch } from './api-client';

/** UC-08 public shop API (docs/design/api.md §2.3). */
export type ShopStatus = 'PREPARING' | 'ACTIVE' | 'PAUSED';

export interface ShopImage {
  id: string;
  url: string;
  thumbnailUrl: string | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface ShopBase {
  id: string;
  slug: string;
  name: string;
  status: ShopStatus;
  isVisitingOpen: boolean;
}

export interface ShopSummary extends ShopBase {
  /** Opening of the story; null when the workshop has not written one. */
  summary: string | null;
  /** First workshop photo, else the avatar. */
  cover: ShopImage | null;
}

export interface ShopDetail extends ShopBase {
  avatar: ShopImage | null;
  address: string;
  startedYear: number | null;
  story: string | null;
  publicPhones: string[];
  photos: ShopImage[];
  certificates: {
    id: string;
    title: string;
    verification: 'SELF_PROVIDED' | 'VERIFIED';
    images: ShopImage[];
  }[];
  deliveryOptions: { method: 'PICKUP' | 'SHOP_DELIVERY' | 'GHN'; fee: number }[];
  isOwner: boolean;
  categories: { id: string; name: string }[];
}

export interface ShopProduct {
  id: string;
  slug: string;
  name: string;
  kind: 'READY' | 'CUSTOM_ONLY';
  price: number | null;
  availableQty: number;
  image: ShopImage | null;
}

export interface ShopFilters {
  q: string;
  categoryId: string;
  visiting: boolean;
  page: number;
}

export const SHOP_SEARCH_MAX = 100;
export const SHOP_UNAVAILABLE = 'ERR-UC08-01';
export const SHOPS_LOAD_ERROR = 'Không tải được danh sách xưởng. Vui lòng thử lại.';

export const shopHref = (slug: string) => `/shops/${encodeURIComponent(slug)}`;

/** Page number from a URL; anything that is not a sensible page reads as 1. */
export function pageParam(value: string | null): number {
  return value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
}

export function listShops({ q, categoryId, visiting, page }: ShopFilters, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(page) });
  if (q) query.set('q', q);
  if (categoryId) query.set('categoryId', categoryId);
  if (visiting) query.set('visiting', 'true');
  return apiFetch<Page<ShopSummary>>(`/shops?${query}`, { signal });
}

export function listShopProducts(slug: string, page: number, signal?: AbortSignal) {
  return apiFetch<Page<ShopProduct>>(`/shops/${encodeURIComponent(slug)}/products?page=${page}`, {
    signal,
  });
}

export function listCategories(signal?: AbortSignal) {
  return apiFetch<{ id: string; name: string }[]>('/categories', { signal });
}
