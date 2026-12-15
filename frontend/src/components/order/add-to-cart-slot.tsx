'use client';

import { ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { useStorefront } from '@/components/providers/storefront-provider';

/**
 * SLOT — owner: Giang Tuấn Minh (UC-30). Placed by Lê Chi on the product detail page (UC-11).
 * Adds one unit (UC-30 step 1-3); the header popover confirms and the page does not reload.
 * Hidden for Admin (BR-9); the API still checks every rule (BR-2) for pages opened earlier.
 */
export interface AddToCartSlotProps {
  productId: string;
  availableQty: number;
}

export function AddToCartSlot({ productId, availableQty }: AddToCartSlotProps) {
  const { addToCart, canUseCart } = useStorefront();
  const [busy, setBusy] = useState(false);
  if (!canUseCart) return null;

  const soldOut = availableQty <= 0;
  return (
    <button
      type="button"
      disabled={soldOut || busy}
      onClick={() => {
        setBusy(true);
        void addToCart(productId).finally(() => setBusy(false));
      }}
      className="inline-flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 text-sm font-semibold text-[var(--cta-fg)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:cursor-not-allowed disabled:bg-[var(--bg-hover)] disabled:text-[var(--text-muted)] disabled:shadow-none"
    >
      <ShoppingBag className="h-4 w-4" />
      {soldOut ? 'Hết hàng' : 'Thêm vào giỏ'}
    </button>
  );
}
