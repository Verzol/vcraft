/** UC-09 products of the signed-in artisan: API calls and copy shared by /seller/products. */
import type {
  ProductInput,
  ProductKind,
  ProductVisibility,
} from '@/components/seller/products/product-model';
import { apiFetch } from './api-client';
import type { ShopImage, ShopStatus } from './seller-shop';
import type { Page } from './shops';

export interface SellerProductSummary {
  id: string;
  slug: string;
  name: string;
  kind: ProductKind;
  price: number | null;
  availableQty: number;
  visibility: ProductVisibility;
  category: { id: string; name: string } | null;
  image: { id: string; url: string; thumbnailUrl: string | null } | null;
}

export type SellerProductPage = Page<SellerProductSummary> & { shopStatus: ShopStatus };

export interface SellerProduct {
  id: string;
  slug: string;
  name: string;
  kind: ProductKind;
  categoryId: string | null;
  category: { id: string; name: string; status: 'PUBLISHED' | 'HIDDEN' } | null;
  description: string | null;
  price: number | null;
  availableQty: number;
  weightGram: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  visibility: ProductVisibility;
  everPublished: boolean;
  images: ShopImage[];
  shopStatus: ShopStatus;
}

export const PRODUCTS_PATH = '/seller/products';
/** Where ERR-UC09-08 sends the artisan (UC-07). */
export const DELIVERY_HREF = '/seller/shop#delivery';
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';
export const PRODUCT_SEARCH_MAX = 100;

export const ERR = {
  INVALID_INFO: 'ERR-UC09-01',
  INVALID_IMAGE: 'ERR-UC09-02',
  INCOMPLETE: 'ERR-UC09-03',
  FORBIDDEN: 'ERR-UC09-05',
  NO_CATEGORY: 'ERR-UC09-06',
  KIND_LOCKED: 'ERR-UC09-07',
  NO_DELIVERY: 'ERR-UC09-08',
  STOCK_CHANGED: 'ERR-SYS-09',
} as const;

export const MESSAGES = {
  [ERR.INVALID_INFO]: 'Thông tin sản phẩm chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.',
  [ERR.INVALID_IMAGE]:
    'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB, tối đa 10 ảnh.',
  [ERR.NO_CATEGORY]:
    'Chưa có phân loại để chọn. Bạn vẫn lưu nháp được; vui lòng liên hệ BQL để thêm phân loại.',
  [ERR.KIND_LOCKED]:
    'Sản phẩm có sẵn đã từng hiển thị không đổi sang chỉ nhận đặt riêng được. Hãy ẩn sản phẩm này và tạo sản phẩm mới.',
} as const;

export const VISIBILITY_LABEL: Record<ProductVisibility, string> = {
  DRAFT: 'Nháp',
  PUBLISHED: 'Hiển thị',
  HIDDEN: 'Ẩn',
};
export const VISIBILITY_TONE = { DRAFT: 'info', PUBLISHED: 'success', HIDDEN: 'neutral' } as const;
export const KIND_LABEL: Record<ProductKind, string> = {
  READY: 'Có sẵn',
  CUSTOM_ONLY: 'Chỉ nhận đặt riêng',
};

export function listSellerProducts(
  { q, visibility, page }: { q: string; visibility: ProductVisibility | ''; page: number },
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ page: String(page) });
  if (q) query.set('q', q);
  if (visibility) query.set('visibility', visibility);
  return apiFetch<SellerProductPage>(`/seller/products?${query}`, { signal, cache: 'no-store' });
}

export const getSellerProduct = (id: string, signal?: AbortSignal) =>
  apiFetch<SellerProduct>(`/seller/products/${id}`, { signal, cache: 'no-store' });

export const createProduct = (input: ProductInput) =>
  apiFetch<SellerProduct>('/seller/products', { method: 'POST', body: input });

export const updateProduct = (id: string, input: ProductInput) =>
  apiFetch<SellerProduct>(`/seller/products/${id}`, { method: 'PATCH', body: input });

export const deleteProduct = (id: string) =>
  apiFetch<void>(`/seller/products/${id}`, { method: 'DELETE' });

/** Uploads one image; saving the product afterwards attaches it. */
export function uploadProductImage(file: File, signal?: AbortSignal) {
  const form = new FormData();
  form.append('file', file);
  form.append('ownerKind', 'PRODUCT');
  form.append('purpose', 'GALLERY');
  return apiFetch<ShopImage>('/assets/upload', { method: 'POST', body: form, signal });
}
