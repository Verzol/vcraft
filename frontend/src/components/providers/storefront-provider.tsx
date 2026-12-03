'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { useAuth } from '@/components/providers/auth-provider';
import { STORE_PRODUCTS, type StoreProduct } from '@/lib/catalog-data';

/**
 * Storefront state: cart (UC-30), wishlist, quick view.
 *
 * Cart rules (BRD 08-order, UC-30):
 * - One line per product (no colour/size variants, BRD 02), quantity 1..stock (BR-7).
 * - Adding does not reserve stock (BR-1). Price and availability are always the current ones (BR-6).
 * - Grouped by workshop; "Mua hàng" checks out the selected items of ONE workshop (BR-4).
 *   Selection is screen-only state, never saved (Data Fields: "Chọn món").
 * - Items that cannot be bought now go to "Không khả dụng" with a reason (BR-5).
 * - Admin has no cart (BR-9).
 * - Guest cart lives in localStorage (BR-3). TODO(UC-30, Giang Tuấn Minh): account cart via API + merge on login.
 */

export interface CartItem {
  key: string;
  product: StoreProduct;
  quantity: number;
}

export interface CartGroup {
  workshopId: string;
  workshopName: string;
  workshopVerified: boolean;
  items: CartItem[];
  /** Items of this group that are ticked. */
  selected: CartItem[];
  /** Sum of the ticked items (BRD: "Tạm tính của nhóm", shipping not included). */
  subtotal: number;
  /** Sum of every item in the group, for the quick drawer. */
  total: number;
}

export interface UnavailableItem {
  item: CartItem;
  reason: string;
}

/** A line as drawn: `removed` lines show as a one-line "Hoàn tác" row where they were. */
export interface CartRow {
  item: CartItem;
  removed: boolean;
}

/** One workshop block as drawn. `group` is null when only just-removed lines are left in it. */
export interface CartSection {
  workshopId: string;
  group: CartGroup | null;
  rows: CartRow[];
}

export interface UnavailableRow extends UnavailableItem {
  removed: boolean;
}

export interface WishlistRow {
  product: StoreProduct;
  removed: boolean;
}

/** How long a removed cart line or saved item can be brought back from its "Hoàn tác" row. */
export const UNDO_MS = 5000;

export interface CartAddedEvent {
  id: number;
  product: StoreProduct;
  quantity: number;
}

interface StorefrontContextValue {
  cart: CartItem[];
  /** False until the saved cart has been read (avoid flashing "empty" on first paint). */
  cartReady: boolean;
  /** Lines in the cart (BRD: the cart icon counts lines, "99+" from 100). */
  cartLines: number;
  groups: CartGroup[];
  unavailable: UnavailableItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  canUseCart: boolean;
  /** `silent`: no header popover (the caller shows its own confirmation, e.g. the wishlist panel). */
  addToCart: (product: StoreProduct, options?: { quantity?: number; silent?: boolean }) => boolean;
  /** Quantity of this product already in the cart (0 if none). */
  quantityInCart: (productId: string) => number;
  lastAdded: CartAddedEvent | null;
  dismissLastAdded: () => void;
  updateQuantity: (key: string, quantity: number) => void;
  /** Inline message per line (ERR-UC30-01 / -02), cleared on the next valid change. */
  lineNotices: Record<string, string>;
  removeFromCart: (key: string) => void;
  /** Workshop blocks in cart order, with just-removed lines left in place for undo. */
  cartSections: CartSection[];
  unavailableRows: UnavailableRow[];
  /** Lines removed in the last few seconds that can still be undone. */
  removedLines: CartItem[];
  undoRemove: (key: string) => void;
  /** Drops every pending undo row, e.g. when a drawer closes. */
  clearRemoved: () => void;
  isSelected: (key: string) => boolean;
  toggleSelected: (key: string) => void;
  setGroupSelected: (workshopId: string, selected: boolean) => void;
  checkoutGroup: (workshopId: string) => void;
  wishlist: string[];
  wishlistCount: number;
  /** Saved products, newest first. Wishlist is outside MVP1 (BRD 02), so it lives in this browser only. */
  wishlistProducts: StoreProduct[];
  wishlistOpen: boolean;
  setWishlistOpen: (open: boolean) => void;
  isWishlisted: (productId: string) => boolean;
  /** `inline`: called from the wishlist panel, which shows its own "Hoàn tác" row instead of a toast. */
  toggleWishlist: (product: StoreProduct, options?: { inline?: boolean }) => void;
  /** Saved products as drawn in the panel, with just-removed ones left in place for undo. */
  wishlistRows: WishlistRow[];
  undoUnsave: (productId: string) => void;
  quickViewProduct: StoreProduct | null;
  setQuickViewProduct: (product: StoreProduct | null) => void;
}

interface StoredCartEntry {
  productId: string;
  quantity: number;
}

const CART_KEY = 'vcraft_storefront_cart_v2';
const LEGACY_CART_KEY = 'vcraft_storefront_cart_v1';
const WISHLIST_KEY = 'vcraft_storefront_wishlist_v1';

/** Why a cart line cannot be bought now (BR-5). `null` = available. */
export function unavailableReason(product: StoreProduct): string | null {
  if (product.kind !== 'READY') return 'Sản phẩm chỉ nhận đặt riêng';
  if (product.stock <= 0) return 'Hết hàng';
  return null;
}

/** Why a product cannot be added (ERR-UC30-03 reasons). `null` = can add. */
function addBlockReason(product: StoreProduct): string | null {
  if (product.kind !== 'READY') return 'sản phẩm này chỉ nhận đặt riêng';
  if (product.stock <= 0) return 'sản phẩm đã hết hàng';
  return null;
}

const exceeds = (available: number) => `Chỉ còn ${available} sản phẩm. Số lượng trong giỏ đã được điều chỉnh.`;

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

export function StorefrontProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToastStack();
  const { user } = useAuth();
  const canUseCart = !(user?.accountType === 'ADMIN' || user?.accountType === 'SUPER_ADMIN');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [deselected, setDeselected] = useState<Set<string>>(() => new Set());
  const [lineNotices, setLineNotices] = useState<Record<string, string>>({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState<CartAddedEvent | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<StoreProduct | null>(null);
  const [hydrated, setHydrated] = useState(false);
  // Pending undo rows; each drops out after UNDO_MS.
  const [removedCart, setRemovedCart] = useState<{ item: CartItem; index: number }[]>([]);
  const [removedSaved, setRemovedSaved] = useState<{ product: StoreProduct; index: number }[]>([]);
  const undoTimers = useRef(new Map<string, number>());
  const addedSeq = useRef(0);
  // Latest cart for event handlers (quantity checks need the value before React re-renders).
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  // Restore. v1 kept one line per colour; v2 has one line per product, so v1 lines are merged.
  // Reading localStorage after mount is the intended sync with an external store: rendering it on the server
  // would mismatch hydration, so the setState calls here are deliberate.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CART_KEY) ?? window.localStorage.getItem(LEGACY_CART_KEY);
      if (raw) {
        const entries = JSON.parse(raw) as StoredCartEntry[];
        const merged = new Map<string, number>();
        for (const entry of entries) {
          if (entry && typeof entry.productId === 'string' && entry.quantity > 0) {
            merged.set(entry.productId, (merged.get(entry.productId) ?? 0) + Math.floor(entry.quantity));
          }
        }
        const restored: CartItem[] = [];
        const notices: Record<string, string> = {};
        for (const [productId, quantity] of merged) {
          const product = STORE_PRODUCTS.find((p) => p.id === productId);
          if (!product) continue;
          // BR-7: stock fell below the cart quantity since last visit.
          const capped = product.stock > 0 ? Math.min(quantity, product.stock) : quantity;
          if (capped < quantity) notices[product.id] = exceeds(product.stock);
          restored.push({ key: product.id, product, quantity: capped });
        }
        setCart(restored);
        setLineNotices(notices);
      }
      window.localStorage.removeItem(LEGACY_CART_KEY);

      const rawWishlist = window.localStorage.getItem(WISHLIST_KEY);
      if (rawWishlist) {
        const parsed = JSON.parse(rawWishlist) as string[];
        if (Array.isArray(parsed)) setWishlist(parsed);
      }
    } catch {
      // Corrupt storage: start with an empty cart.
    } finally {
      setHydrated(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!hydrated) return;
    try {
      const stored: StoredCartEntry[] = cart.map((item) => ({ productId: item.product.id, quantity: item.quantity }));
      window.localStorage.setItem(CART_KEY, JSON.stringify(stored));
    } catch {
      // Storage full or blocked: the cart still works for this visit.
    }
  }, [cart, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist, hydrated]);

  const setNotice = useCallback((key: string, message: string | null) => {
    setLineNotices((prev) => {
      if (!message) {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: message };
    });
  }, []);

  const addToCart = useCallback(
    (product: StoreProduct, options?: { quantity?: number; silent?: boolean }) => {
      if (!canUseCart) {
        toast({ type: 'error', title: 'Tài khoản quản trị không dùng được chức năng mua hàng.', description: 'ERR-UC30-05' });
        return false;
      }
      const blocked = addBlockReason(product);
      if (blocked) {
        toast({ type: 'error', title: `Không thể thêm sản phẩm này vào giỏ: ${blocked}.`, description: 'ERR-UC30-03' });
        return false;
      }
      const wanted = Math.max(1, Math.floor(options?.quantity ?? 1));
      const current = cartRef.current.find((item) => item.key === product.id)?.quantity ?? 0;
      const next = Math.min(current + wanted, product.stock);
      const added = next - current;

      if (added <= 0) {
        toast({ type: 'info', title: `Giỏ đã có đủ ${product.stock} sản phẩm còn bán`, description: product.name });
        return false;
      }
      setCart((prev) =>
        prev.some((item) => item.key === product.id)
          ? prev.map((item) => (item.key === product.id ? { ...item, quantity: next } : item))
          : [...prev, { key: product.id, product, quantity: next }],
      );
      setDeselected((prev) => {
        if (!prev.has(product.id)) return prev;
        const copy = new Set(prev);
        copy.delete(product.id);
        return copy;
      });
      setNotice(product.id, added < wanted ? exceeds(product.stock) : null);
      // The header popover is the confirmation (UC-30 step 3); the drawer opens only when asked.
      if (!options?.silent) {
        addedSeq.current += 1;
        setLastAdded({ id: addedSeq.current, product, quantity: added });
      }
      return true;
    },
    [canUseCart, toast, setNotice],
  );

  const dismissLastAdded = useCallback(() => setLastAdded(null), []);

  const updateQuantity = useCallback(
    (key: string, quantity: number) => {
      const item = cartRef.current.find((line) => line.key === key);
      if (!item) return;
      const available = Math.max(1, item.product.stock);
      if (!Number.isInteger(quantity) || quantity < 1) {
        setNotice(key, `Số lượng phải là số nguyên từ 1 đến ${available}.`);
        return;
      }
      const capped = Math.min(quantity, available);
      setNotice(key, capped < quantity ? exceeds(available) : null);
      setCart((prev) => prev.map((line) => (line.key === key ? { ...line, quantity: capped } : line)));
    },
    [setNotice],
  );

  const stopUndoTimer = useCallback((id: string) => {
    const timer = undoTimers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    undoTimers.current.delete(id);
  }, []);

  const startUndoTimer = useCallback(
    (id: string, expire: () => void) => {
      stopUndoTimer(id);
      undoTimers.current.set(
        id,
        window.setTimeout(() => {
          undoTimers.current.delete(id);
          expire();
        }, UNDO_MS),
      );
    },
    [stopUndoTimer],
  );

  useEffect(() => {
    const timers = undoTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
    };
  }, []);

  const removeFromCart = useCallback(
    (key: string) => {
      const index = cartRef.current.findIndex((line) => line.key === key);
      if (index < 0) return;
      const removed = cartRef.current[index];
      setCart((prev) => prev.filter((line) => line.key !== key));
      setNotice(key, null);
      // No toast: the line turns into a "Hoàn tác" row in place (drawer and /cart).
      setRemovedCart((prev) => [...prev.filter((r) => r.item.key !== key), { item: removed, index }]);
      startUndoTimer(`cart:${key}`, () => setRemovedCart((prev) => prev.filter((r) => r.item.key !== key)));
    },
    [setNotice, startUndoTimer],
  );

  const undoRemove = useCallback(
    (key: string) => {
      const entry = removedCart.find((r) => r.item.key === key);
      stopUndoTimer(`cart:${key}`);
      setRemovedCart((prev) => prev.filter((r) => r.item.key !== key));
      if (!entry) return;
      setCart((prev) => {
        if (prev.some((line) => line.key === key)) return prev;
        const copy = [...prev];
        copy.splice(Math.min(entry.index, copy.length), 0, entry.item);
        return copy;
      });
    },
    [removedCart, stopUndoTimer],
  );

  const clearRemoved = useCallback(() => {
    for (const timer of undoTimers.current.values()) window.clearTimeout(timer);
    undoTimers.current.clear();
    setRemovedCart((prev) => (prev.length ? [] : prev));
    setRemovedSaved((prev) => (prev.length ? [] : prev));
  }, []);

  const isSelected = useCallback((key: string) => !deselected.has(key), [deselected]);

  const toggleSelected = useCallback((key: string) => {
    setDeselected((prev) => {
      const copy = new Set(prev);
      if (copy.has(key)) copy.delete(key);
      else copy.add(key);
      return copy;
    });
  }, []);

  const setGroupSelected = useCallback((workshopId: string, selected: boolean) => {
    const keys = cartRef.current.filter((line) => line.product.workshopId === workshopId).map((line) => line.key);
    setDeselected((prev) => {
      const copy = new Set(prev);
      for (const key of keys) {
        if (selected) copy.delete(key);
        else copy.add(key);
      }
      return copy;
    });
  }, []);

  const toggleWishlist = useCallback(
    (product: StoreProduct, options?: { inline?: boolean }) => {
      // Decide from the current list, then update and toast separately: a toast inside the state
      // updater would set another component's state during render.
      const index = wishlist.indexOf(product.id);
      if (index >= 0 && options?.inline) {
        setWishlist((prev) => prev.filter((id) => id !== product.id));
        setRemovedSaved((prev) => [...prev.filter((r) => r.product.id !== product.id), { product, index }]);
        startUndoTimer(`saved:${product.id}`, () =>
          setRemovedSaved((prev) => prev.filter((r) => r.product.id !== product.id)),
        );
      } else if (index >= 0) {
        setWishlist((prev) => prev.filter((id) => id !== product.id));
        toast({
          type: 'success',
          title: 'Đã bỏ khỏi yêu thích',
          description: product.name,
          duration: UNDO_MS,
          action: {
            label: 'Hoàn tác',
            onClick: () =>
              setWishlist((prev) => {
                if (prev.includes(product.id)) return prev;
                const copy = [...prev];
                copy.splice(Math.min(index, copy.length), 0, product.id);
                return copy;
              }),
          },
        });
      } else {
        // Newest first, like every marketplace's saved list.
        setWishlist((prev) => [product.id, ...prev.filter((id) => id !== product.id)]);
        toast({ type: 'success', title: 'Đã lưu vào yêu thích', description: product.name });
      }
    },
    [toast, wishlist, startUndoTimer],
  );

  const undoUnsave = useCallback(
    (productId: string) => {
      const entry = removedSaved.find((r) => r.product.id === productId);
      stopUndoTimer(`saved:${productId}`);
      setRemovedSaved((prev) => prev.filter((r) => r.product.id !== productId));
      if (!entry) return;
      setWishlist((prev) => {
        if (prev.includes(productId)) return prev;
        const copy = [...prev];
        copy.splice(Math.min(entry.index, copy.length), 0, productId);
        return copy;
      });
    },
    [removedSaved, stopUndoTimer],
  );

  const wishlistProducts = useMemo(
    () => wishlist.map((id) => STORE_PRODUCTS.find((p) => p.id === id)).filter((p): p is StoreProduct => Boolean(p)),
    [wishlist],
  );

  /** Puts pending undo entries back at their old index so their rows show where the item was. */
  const wishlistRows = useMemo<WishlistRow[]>(() => {
    const rows: WishlistRow[] = wishlistProducts.map((product) => ({ product, removed: false }));
    for (const { product, index } of [...removedSaved].sort((a, b) => a.index - b.index)) {
      if (wishlist.includes(product.id)) continue;
      rows.splice(Math.min(index, rows.length), 0, { product, removed: true });
    }
    return rows;
  }, [wishlistProducts, removedSaved, wishlist]);

  const quantityInCart = useCallback((productId: string) => cart.find((line) => line.key === productId)?.quantity ?? 0, [cart]);

  const isWishlisted = useCallback((productId: string) => wishlist.includes(productId), [wishlist]);

  const { groups, unavailable } = useMemo(() => {
    const byWorkshop = new Map<string, CartGroup>();
    const blocked: UnavailableItem[] = [];
    for (const item of cart) {
      const reason = unavailableReason(item.product);
      if (reason) {
        blocked.push({ item, reason });
        continue;
      }
      const p = item.product;
      let group = byWorkshop.get(p.workshopId);
      if (!group) {
        group = { workshopId: p.workshopId, workshopName: p.workshopName, workshopVerified: p.workshopVerified, items: [], selected: [], subtotal: 0, total: 0 };
        byWorkshop.set(p.workshopId, group);
      }
      const lineTotal = p.price * item.quantity;
      group.items.push(item);
      group.total += lineTotal;
      if (!deselected.has(item.key)) {
        group.selected.push(item);
        group.subtotal += lineTotal;
      }
    }
    return { groups: [...byWorkshop.values()], unavailable: blocked };
  }, [cart, deselected]);

  // Same order as the cart, with pending undo lines put back at their old index.
  const { cartSections, unavailableRows, removedLines } = useMemo(() => {
    const inCart = new Set(cart.map((line) => line.key));
    const pending = removedCart.filter((r) => !inCart.has(r.item.key));
    const removedKeys = new Set(pending.map((r) => r.item.key));
    const display = [...cart];
    for (const { item, index } of [...pending].sort((a, b) => a.index - b.index)) {
      display.splice(Math.min(index, display.length), 0, item);
    }
    const sections = new Map<string, CartSection>();
    const blockedRows: UnavailableRow[] = [];
    for (const item of display) {
      const removed = removedKeys.has(item.key);
      const reason = unavailableReason(item.product);
      if (reason) {
        blockedRows.push({ item, reason, removed });
        continue;
      }
      const workshopId = item.product.workshopId;
      let section = sections.get(workshopId);
      if (!section) {
        section = { workshopId, group: groups.find((g) => g.workshopId === workshopId) ?? null, rows: [] };
        sections.set(workshopId, section);
      }
      section.rows.push({ item, removed });
    }
    return {
      cartSections: [...sections.values()],
      unavailableRows: blockedRows,
      removedLines: pending.map((r) => r.item),
    };
  }, [cart, removedCart, groups]);

  const checkoutGroup = useCallback(
    (workshopId: string) => {
      const group = groups.find((g) => g.workshopId === workshopId);
      if (!group || group.selected.length === 0) return;
      // TODO(UC-31): go to checkout with these items. Until then, say what would be bought.
      toast({
        type: 'info',
        title: `Mua ${group.selected.length} món của ${group.workshopName}`,
        description: 'Bước thanh toán (UC-31) chưa làm.',
      });
    },
    [groups, toast],
  );

  const value = useMemo<StorefrontContextValue>(
    () => ({
      cart,
      cartReady: hydrated,
      cartLines: cart.length,
      groups,
      unavailable,
      cartOpen,
      setCartOpen,
      canUseCart,
      addToCart,
      lastAdded,
      dismissLastAdded,
      updateQuantity,
      lineNotices,
      removeFromCart,
      cartSections,
      unavailableRows,
      removedLines,
      undoRemove,
      clearRemoved,
      isSelected,
      toggleSelected,
      setGroupSelected,
      checkoutGroup,
      wishlist,
      wishlistCount: wishlist.length,
      wishlistRows,
      undoUnsave,
      wishlistProducts,
      wishlistOpen,
      setWishlistOpen,
      quantityInCart,
      isWishlisted,
      toggleWishlist,
      quickViewProduct,
      setQuickViewProduct,
    }),
    [
      hydrated,
      cart,
      groups,
      unavailable,
      cartOpen,
      canUseCart,
      addToCart,
      lastAdded,
      dismissLastAdded,
      updateQuantity,
      lineNotices,
      removeFromCart,
      cartSections,
      unavailableRows,
      removedLines,
      undoRemove,
      clearRemoved,
      isSelected,
      toggleSelected,
      setGroupSelected,
      checkoutGroup,
      wishlist,
      wishlistRows,
      undoUnsave,
      wishlistProducts,
      wishlistOpen,
      quantityInCart,
      isWishlisted,
      toggleWishlist,
      quickViewProduct,
    ],
  );

  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>;
}

export function useStorefront() {
  const ctx = useContext(StorefrontContext);
  if (!ctx) throw new Error('useStorefront must be used inside StorefrontProvider');
  return ctx;
}
