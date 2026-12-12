'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { useAuth } from '@/components/providers/auth-provider';
import { ApiError } from '@/lib/api-client';
import { loginHref } from '@/lib/auth-redirect';
import {
  ADD_BLOCK_REASON,
  addCartItem,
  ERR_ADMIN,
  ERR_CANNOT_ADD,
  ERR_INVALID_QUANTITY,
  ERR_OVER_STOCK,
  getCart,
  invalidQuantityMessage,
  LOAD_FAILED_MESSAGE,
  MERGE_ADJUSTED_MESSAGE,
  mergeCart,
  overStockMessage,
  previewCart,
  readGuestCart,
  removeCartItem,
  setCartQuantity,
  viewLines,
  writeGuestCart,
  type CartApiLine,
  type CartView,
  type StoredCartLine,
} from '@/lib/cart';
import { STORE_PRODUCTS, type StoreProduct } from '@/lib/catalog-data';
import { checkoutHref } from '@/lib/checkout';

/**
 * Storefront state: cart (UC-30), wishlist, quick view.
 *
 * Cart rules (BRD 08-order, UC-30):
 * - One line per product, quantity 1..stock (BR-7). Adding does not reserve stock (BR-1).
 * - Price and availability always come from the API (BR-6): `/cart` for a signed-in buyer, `/cart/preview`
 *   for the guest cart kept in localStorage (BR-3). Signing in merges the guest cart (`/cart/merge`, Alt-01).
 * - Grouped by workshop; "Mua hàng" checks out the selected items of ONE workshop (BR-4).
 *   Selection is screen-only state, never saved (Data Fields: "Chọn món").
 * - Lines that cannot be bought now come back in "Không khả dụng" with the API's reason (BR-5).
 * - Admin has no cart (BR-9).
 */

/** What a cart line needs to draw a product. */
export interface CartProduct {
  id: string;
  slug: string;
  name: string;
  price: number;
  stock: number;
  image: string | null;
  workshopId: string;
  workshopName: string;
  workshopSlug: string;
}

export interface CartItem {
  key: string;
  product: CartProduct;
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
  product: CartProduct;
  quantity: number;
}

interface StorefrontContextValue {
  cart: CartItem[];
  /** False until the cart has been loaded once (avoid flashing "empty" on first paint). */
  cartReady: boolean;
  /** ERR-UC30-04 shown at the cart with a retry button; the last cart stays on screen. */
  cartError: string | null;
  reloadCart: () => void;
  /** Lines in the cart (BRD: the cart icon counts lines, "99+" from 100). */
  cartLines: number;
  groups: CartGroup[];
  unavailable: UnavailableItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  canUseCart: boolean;
  /** `silent`: no header popover (the caller shows its own confirmation, e.g. the wishlist panel). */
  addToCart: (productId: string, options?: { quantity?: number; silent?: boolean }) => Promise<boolean>;
  /** Quantity of this product already in the cart (0 if none). */
  quantityInCart: (productId: string) => number;
  lastAdded: CartAddedEvent | null;
  dismissLastAdded: () => void;
  updateQuantity: (key: string, quantity: number) => void;
  /** Inline message per line (ERR-UC30-01 / -02), cleared on the next change. */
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

const WISHLIST_KEY = 'vcraft_storefront_wishlist_v1';
const EMPTY_VIEW: CartView = { groups: [], unavailable: [], lineCount: 0 };

const toItem = (line: CartApiLine): CartItem => ({
  key: line.productId,
  quantity: line.quantity,
  product: {
    id: line.productId,
    slug: line.slug,
    name: line.name,
    price: line.price,
    stock: line.availableQty,
    image: line.image?.thumbnailUrl ?? line.image?.url ?? null,
    workshopId: line.shop.id,
    workshopName: line.shop.name,
    workshopSlug: line.shop.slug,
  },
});

const lineOf = (view: CartView, productId: string) =>
  viewLines(view).find((l) => l.productId === productId);

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

export function StorefrontProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToastStack();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const canUseCart = !(user?.accountType === 'ADMIN' || user?.accountType === 'SUPER_ADMIN');
  const mode: 'pending' | 'none' | 'guest' | 'account' = authLoading
    ? 'pending'
    : !canUseCart
      ? 'none'
      : user
        ? 'account'
        : 'guest';

  const [view, setView] = useState<CartView | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);
  const [deselected, setDeselected] = useState<Set<string>>(() => new Set());
  const [lineNotices, setLineNotices] = useState<Record<string, string>>({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState<CartAddedEvent | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<StoreProduct | null>(null);
  const [hydrated, setHydrated] = useState(false);
  // Pending undo rows; each drops out after UNDO_MS.
  const [removedCart, setRemovedCart] = useState<{ item: CartItem; index: number; reason?: string }[]>([]);
  const [removedSaved, setRemovedSaved] = useState<{ product: StoreProduct; index: number }[]>([]);
  const undoTimers = useRef(new Map<string, number>());
  const addedSeq = useRef(0);
  // Latest values for event handlers and queued API calls.
  const viewRef = useRef<CartView>(EMPTY_VIEW);
  const modeRef = useRef(mode);
  const guestLines = useRef<StoredCartLine[]>([]);
  // Cart calls run one after another so a slow response never overwrites a newer one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const enqueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(task, task);
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  /** Shows a cart from the API; lines it lowered to the stock get ERR-UC30-01 (BR-7). */
  const applyView = useCallback((next: CartView, notices: Record<string, string> = {}) => {
    viewRef.current = next;
    setView(next);
    setCartError(null);
    const all = { ...notices };
    for (const line of viewLines(next)) {
      if (line.adjusted && !all[line.productId]) all[line.productId] = overStockMessage(line.availableQty);
    }
    setLineNotices(all);
  }, []);

  /** Prices the guest cart and keeps only products the API still knows, with their capped quantity. */
  const previewGuest = useCallback(async (lines: StoredCartLine[]) => {
    const next = lines.length ? await previewCart(lines) : EMPTY_VIEW;
    const qty = new Map(viewLines(next).map((l) => [l.productId, l.quantity]));
    guestLines.current = lines
      .filter((l) => qty.has(l.productId))
      .map((l) => ({ productId: l.productId, quantity: qty.get(l.productId)! }));
    writeGuestCart(guestLines.current);
    return next;
  }, []);

  const loadCart = useCallback(async () => {
    const current = modeRef.current;
    if (current === 'pending') return;
    try {
      if (current === 'none') {
        applyView(EMPTY_VIEW);
      } else if (current === 'account') {
        const local = readGuestCart();
        if (local.length) {
          // Alt-01: the browser cart joins the account cart, then the browser copy is cleared.
          const merged = await mergeCart(local);
          writeGuestCart([]);
          guestLines.current = [];
          applyView(merged);
          if (merged.adjusted) toast({ type: 'info', title: MERGE_ADJUSTED_MESSAGE });
        } else {
          applyView(await getCart());
        }
      } else {
        applyView(await previewGuest(readGuestCart()));
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === ERR_ADMIN) applyView(EMPTY_VIEW);
      else setCartError(LOAD_FAILED_MESSAGE);
    }
  }, [applyView, previewGuest, toast]);

  useEffect(() => {
    if (mode === 'pending') return;
    void enqueue(loadCart);
  }, [mode, user?.id, enqueue, loadCart]);

  const reloadCart = useCallback(() => void enqueue(loadCart), [enqueue, loadCart]);

  // Wishlist (browser only). Reading localStorage after mount is the intended sync with an external store.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const rawWishlist = window.localStorage.getItem(WISHLIST_KEY);
      if (rawWishlist) {
        const parsed = JSON.parse(rawWishlist) as string[];
        if (Array.isArray(parsed)) setWishlist(parsed);
      }
    } catch {
      // Corrupt storage: start with an empty list.
    } finally {
      setHydrated(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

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

  /** Handles a failed cart write: per-line errors inline, the rest as ERR-UC30-04 at the cart. */
  const handleWriteError = useCallback(
    async (err: unknown, productId: string) => {
      if (err instanceof ApiError && err.code === ERR_OVER_STOCK) {
        const next = modeRef.current === 'account' ? await getCart() : viewRef.current;
        applyView(next, { [productId]: err.message });
        return;
      }
      if (err instanceof ApiError && err.code === ERR_INVALID_QUANTITY) {
        setNotice(productId, err.message);
        return;
      }
      if (err instanceof ApiError && (err.code === ERR_CANNOT_ADD || err.code === ERR_ADMIN)) {
        toast({ type: 'error', title: err.message, description: err.code });
        await loadCart();
        return;
      }
      if (err instanceof ApiError && err.status === 401) return; // UC-04 Alt-08 handles re-login.
      setCartError(LOAD_FAILED_MESSAGE);
      // Put the last saved cart back on screen after an optimistic change.
      setView(viewRef.current);
    },
    [applyView, loadCart, setNotice, toast],
  );

  const addToCart = useCallback(
    (productId: string, options?: { quantity?: number; silent?: boolean }) => {
      if (!canUseCart) {
        toast({ type: 'error', title: 'Tài khoản quản trị không dùng được chức năng mua hàng.', description: ERR_ADMIN });
        return Promise.resolve(false);
      }
      const wanted = Math.max(1, Math.floor(options?.quantity ?? 1));
      return enqueue(async () => {
        const before = lineOf(viewRef.current, productId)?.quantity ?? 0;
        let next: CartView;
        let notice: string | null = null;
        try {
          if (modeRef.current === 'account') {
            try {
              next = await addCartItem(productId, wanted === 1 ? undefined : wanted);
            } catch (err) {
              if (!(err instanceof ApiError && err.code === ERR_OVER_STOCK)) throw err;
              notice = err.message;
              next = await getCart();
            }
          } else {
            // Guest: the API checks the product (BR-2) through the preview; nothing is saved server side.
            const candidate = guestLines.current.some((l) => l.productId === productId)
              ? guestLines.current.map((l) => (l.productId === productId ? { ...l, quantity: before + wanted } : l))
              : [...guestLines.current, { productId, quantity: wanted }];
            const preview = await previewCart(candidate);
            const line = lineOf(preview, productId);
            const blocked = !line ? 'Sản phẩm không còn bán' : line.unavailableReason;
            if (blocked) {
              toast({
                type: 'error',
                title: `Không thể thêm sản phẩm này vào giỏ: ${ADD_BLOCK_REASON[blocked] ?? blocked.toLowerCase()}.`,
                description: ERR_CANNOT_ADD,
              });
              return false;
            }
            if (line!.quantity < before + wanted) notice = overStockMessage(line!.availableQty);
            next = await previewGuest(candidate);
          }
        } catch (err) {
          if (err instanceof ApiError && err.code === ERR_CANNOT_ADD) {
            toast({ type: 'error', title: err.message, description: err.code });
          } else if (err instanceof ApiError && err.code === ERR_ADMIN) {
            toast({ type: 'error', title: err.message, description: err.code });
          } else if (!(err instanceof ApiError && err.status === 401)) {
            toast({ type: 'error', title: 'Chưa thêm được vào giỏ', description: LOAD_FAILED_MESSAGE });
          }
          return false;
        }

        const line = lineOf(next, productId);
        applyView(next, notice ? { [productId]: notice } : {});
        const added = (line?.quantity ?? 0) - before;
        if (added <= 0 || !line) {
          // AC-04: already at the stock, nothing added.
          toast({ type: 'warning', title: notice ?? overStockMessage(line?.availableQty ?? 0), description: ERR_OVER_STOCK });
          return false;
        }
        setDeselected((prev) => {
          if (!prev.has(productId)) return prev;
          const copy = new Set(prev);
          copy.delete(productId);
          return copy;
        });
        // The header popover is the confirmation (UC-30 step 3); the drawer opens only when asked.
        if (!options?.silent) {
          addedSeq.current += 1;
          setLastAdded({ id: addedSeq.current, product: toItem(line).product, quantity: added });
        }
        return true;
      });
    },
    [canUseCart, toast, enqueue, applyView, previewGuest],
  );

  const dismissLastAdded = useCallback(() => setLastAdded(null), []);

  const updateQuantity = useCallback(
    (key: string, quantity: number) => {
      const line = lineOf(viewRef.current, key);
      if (!line) return;
      if (!Number.isInteger(quantity) || quantity < 1) {
        // Alt-03: checked here first so the old quantity stays without a round trip.
        setNotice(key, invalidQuantityMessage(line.availableQty));
        return;
      }
      if (quantity === line.quantity) return;
      // Optimistic: the stepper moves at once; the API answer replaces it.
      setView((prev) =>
        prev && {
          ...prev,
          groups: prev.groups.map((g) => ({
            ...g,
            items: g.items.map((l) => (l.productId === key ? { ...l, quantity: Math.min(quantity, l.availableQty) } : l)),
          })),
        },
      );
      void enqueue(async () => {
        try {
          if (modeRef.current === 'account') {
            applyView(await setCartQuantity(key, quantity));
          } else {
            const candidate = guestLines.current.map((l) => (l.productId === key ? { ...l, quantity } : l));
            const next = await previewGuest(candidate);
            const saved = lineOf(next, key);
            applyView(next, saved && saved.quantity < quantity ? { [key]: overStockMessage(saved.availableQty) } : {});
          }
        } catch (err) {
          await handleWriteError(err, key);
        }
      });
    },
    [enqueue, applyView, previewGuest, handleWriteError, setNotice],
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

  const cart = useMemo(() => (view ? viewLines(view).map(toItem) : []), [view]);
  // Latest cart for event handlers (undo needs the index before React re-renders).
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  const removeFromCart = useCallback(
    (key: string) => {
      const index = cartRef.current.findIndex((line) => line.key === key);
      if (index < 0) return;
      const removed = cartRef.current[index];
      const reason = viewRef.current.unavailable.find((l) => l.productId === key)?.unavailableReason ?? undefined;
      const without = (v: CartView): CartView => ({
        groups: v.groups
          .map((g) => ({ ...g, items: g.items.filter((l) => l.productId !== key) }))
          .filter((g) => g.items.length > 0),
        unavailable: v.unavailable.filter((l) => l.productId !== key),
        lineCount: Math.max(0, v.lineCount - 1),
      });
      setView((prev) => prev && without(prev));
      setNotice(key, null);
      // No toast: the line turns into a "Hoàn tác" row in place (drawer and /cart).
      setRemovedCart((prev) => [...prev.filter((r) => r.item.key !== key), { item: removed, index, reason }]);
      startUndoTimer(`cart:${key}`, () => setRemovedCart((prev) => prev.filter((r) => r.item.key !== key)));
      void enqueue(async () => {
        try {
          if (modeRef.current === 'account') {
            applyView(await removeCartItem(key));
          } else {
            guestLines.current = guestLines.current.filter((l) => l.productId !== key);
            writeGuestCart(guestLines.current);
            applyView(without(viewRef.current));
          }
        } catch (err) {
          await handleWriteError(err, key);
        }
      });
    },
    [setNotice, startUndoTimer, enqueue, applyView, handleWriteError],
  );

  const undoRemove = useCallback(
    (key: string) => {
      const entry = removedCart.find((r) => r.item.key === key);
      stopUndoTimer(`cart:${key}`);
      setRemovedCart((prev) => prev.filter((r) => r.item.key !== key));
      if (!entry) return;
      void enqueue(async () => {
        try {
          if (modeRef.current === 'account') {
            applyView(await addCartItem(key, entry.item.quantity));
          } else {
            const copy = guestLines.current.filter((l) => l.productId !== key);
            copy.splice(Math.min(entry.index, copy.length), 0, { productId: key, quantity: entry.item.quantity });
            applyView(await previewGuest(copy));
          }
        } catch (err) {
          await handleWriteError(err, key);
        }
      });
    },
    [removedCart, stopUndoTimer, enqueue, applyView, previewGuest, handleWriteError],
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

  const reasons = useMemo(
    () => new Map((view?.unavailable ?? []).map((l) => [l.productId, l.unavailableReason ?? ''])),
    [view],
  );

  const { groups, unavailable } = useMemo(() => {
    const byWorkshop = new Map<string, CartGroup>();
    const blocked: UnavailableItem[] = [];
    for (const item of cart) {
      const reason = reasons.get(item.key);
      if (reason !== undefined) {
        blocked.push({ item, reason });
        continue;
      }
      const p = item.product;
      let group = byWorkshop.get(p.workshopId);
      if (!group) {
        group = { workshopId: p.workshopId, workshopName: p.workshopName, workshopVerified: false, items: [], selected: [], subtotal: 0, total: 0 };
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
  }, [cart, reasons, deselected]);

  // Same order as the cart, with pending undo lines put back at their old index.
  const { cartSections, unavailableRows, removedLines } = useMemo(() => {
    const inCart = new Set(cart.map((line) => line.key));
    const pending = removedCart.filter((r) => !inCart.has(r.item.key));
    const removedKeys = new Set(pending.map((r) => r.item.key));
    const removedReasons = new Map(pending.map((r) => [r.item.key, r.reason]));
    const display = [...cart];
    for (const { item, index } of [...pending].sort((a, b) => a.index - b.index)) {
      display.splice(Math.min(index, display.length), 0, item);
    }
    const sections = new Map<string, CartSection>();
    const blockedRows: UnavailableRow[] = [];
    for (const item of display) {
      const removed = removedKeys.has(item.key);
      const reason = reasons.get(item.key) ?? (removed ? removedReasons.get(item.key) : undefined);
      if (reason !== undefined) {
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
  }, [cart, removedCart, groups, reasons]);

  const checkoutGroup = useCallback(
    (workshopId: string) => {
      const group = groups.find((g) => g.workshopId === workshopId);
      if (!group || group.selected.length === 0) return;
      const href = checkoutHref(group.selected.map((item) => item.key));
      setCartOpen(false);
      // UC-31 Alt-01: a guest signs in first; the browser cart is merged, then checkout opens.
      router.push(user ? href : loginHref(href));
    },
    [groups, router, user],
  );

  const value = useMemo<StorefrontContextValue>(
    () => ({
      cart,
      cartReady: view !== null || cartError !== null,
      cartError,
      reloadCart,
      cartLines: view?.lineCount ?? 0,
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
      view,
      cartError,
      reloadCart,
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
