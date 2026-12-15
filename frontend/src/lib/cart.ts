/** UC-30 cart: API calls, types and the guest cart kept in this browser (BR-3). */
import { apiFetch } from './api-client';

export interface CartShop {
  id: string;
  name: string;
  slug: string;
}

export interface CartApiLine {
  productId: string;
  slug: string;
  name: string;
  price: number;
  availableQty: number;
  quantity: number;
  image: { url: string; thumbnailUrl: string | null } | null;
  shop: CartShop;
  unavailableReason: string | null;
  adjusted: boolean;
}

export interface CartView {
  groups: { shop: CartShop; items: CartApiLine[] }[];
  unavailable: CartApiLine[];
  lineCount: number;
}

export interface StoredCartLine {
  productId: string;
  quantity: number;
}

export const ERR_OVER_STOCK = 'ERR-UC30-01';
export const ERR_INVALID_QUANTITY = 'ERR-UC30-02';
export const ERR_CANNOT_ADD = 'ERR-UC30-03';
export const ERR_LOAD_FAILED = 'ERR-UC30-04';
export const ERR_ADMIN = 'ERR-UC30-05';

export const LOAD_FAILED_MESSAGE = 'Không tải được giỏ hàng. Vui lòng thử lại.';
export const MERGE_ADJUSTED_MESSAGE = 'Một số món đã được điều chỉnh theo số lượng còn bán.';
export const overStockMessage = (available: number) =>
  `Chỉ còn ${available} sản phẩm. Số lượng trong giỏ đã được điều chỉnh.`;
export const invalidQuantityMessage = (available: number) =>
  `Số lượng phải là số nguyên từ 1 đến ${Math.max(1, available)}.`;

/** ERR-UC30-03 {{reason}} for a line the guest cart preview marked unavailable. */
export const ADD_BLOCK_REASON: Record<string, string> = {
  'Sản phẩm của xưởng bạn': 'đây là sản phẩm của xưởng bạn',
  'Sản phẩm không còn bán': 'sản phẩm không còn bán',
  'Xưởng đang tạm ngừng nhận giao dịch mới': 'xưởng đang tạm ngừng nhận giao dịch mới',
  'Hết hàng': 'sản phẩm đã hết hàng',
};

export const getCart = () => apiFetch<CartView>('/cart');

export const previewCart = (items: StoredCartLine[]) =>
  apiFetch<CartView>('/cart/preview', { method: 'POST', body: { items } });

export const addCartItem = (productId: string, quantity?: number) =>
  apiFetch<CartView>('/cart/items', {
    method: 'POST',
    body: quantity === undefined ? { productId } : { productId, quantity },
  });

export const setCartQuantity = (productId: string, quantity: number) =>
  apiFetch<CartView>(`/cart/items/${productId}`, { method: 'PUT', body: { quantity } });

export const removeCartItem = (productId: string) =>
  apiFetch<CartView>(`/cart/items/${productId}`, { method: 'DELETE' });

export const mergeCart = (items: StoredCartLine[]) =>
  apiFetch<CartView & { adjusted: boolean }>('/cart/merge', { method: 'POST', body: { items } });

/** Lines of a view in display order: workshop groups first, then "Không khả dụng". */
export const viewLines = (view: CartView) => [
  ...view.groups.flatMap((g) => g.items),
  ...view.unavailable,
];

const GUEST_CART_KEY = 'vcraft_cart_v3';
/** Earlier demo carts held mock catalog ids that the API does not know. */
const OLD_KEYS = ['vcraft_storefront_cart_v1', 'vcraft_storefront_cart_v2'];

export function readGuestCart(): StoredCartLine[] {
  try {
    for (const key of OLD_KEYS) window.localStorage.removeItem(key);
    const parsed: unknown = JSON.parse(window.localStorage.getItem(GUEST_CART_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is StoredCartLine =>
        !!l &&
        typeof l.productId === 'string' &&
        Number.isInteger(l.quantity) &&
        (l.quantity as number) >= 1,
    );
  } catch {
    return [];
  }
}

export function writeGuestCart(lines: StoredCartLine[]) {
  try {
    if (lines.length === 0) window.localStorage.removeItem(GUEST_CART_KEY);
    else window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(lines));
  } catch {
    // Storage full or blocked: the cart still works for this visit.
  }
}
