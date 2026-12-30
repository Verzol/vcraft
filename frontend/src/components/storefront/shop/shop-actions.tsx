'use client';

import { MapPin, MessageSquareText, Package } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/arc/button/button';
import { useAuth } from '@/components/providers/auth-provider';
import { isAdmin, loginHref } from '@/lib/auth-redirect';
import { shopHref, type ShopDetail } from '@/lib/shops';
import { SHOP_PRODUCTS_ID } from './shop-products';

/** UC-08 step 5: products, map (UC-26) and a request addressed to this shop only (UC-18, BR-11). */
export function ShopActions({
  shop,
}: {
  shop: Pick<ShopDetail, 'id' | 'slug' | 'status' | 'isOwner'>;
}) {
  const router = useRouter();
  const { user, loading } = useAuth();
  // BR-7: never to one's own shop. UC-04 BR-6: admin accounts do not buy.
  const canRequest = !shop.isOwner && user?.shopId !== shop.id && !(user && isAdmin(user));
  const paused = shop.status === 'PAUSED';

  const request = () =>
    // Alt-06: a guest signs in first and comes back to this shop.
    router.push(user ? `/rfqs/new?targetShopId=${shop.id}` : loginHref(shopHref(shop.slug)));

  return (
    <div className="flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-4 sm:p-5">
      {canRequest && (
        <>
          <Button size="lg" onClick={request} loading={loading && !paused} disabled={paused}>
            <MessageSquareText className="h-4 w-4" aria-hidden /> Gửi yêu cầu báo giá
          </Button>
          <p className="text-[13px] text-[var(--text-secondary)]">
            {paused
              ? 'Xưởng đang tạm ngừng nên chưa nhận yêu cầu mới.'
              : 'Yêu cầu chỉ gửi cho xưởng này.'}
          </p>
        </>
      )}
      <Button
        variant="secondary"
        onClick={() => router.push(`/map?shop=${encodeURIComponent(shop.slug)}`)}
      >
        <MapPin className="h-4 w-4" aria-hidden /> Xem trên bản đồ
      </Button>
      <Button
        variant="ghost"
        onClick={() => document.getElementById(SHOP_PRODUCTS_ID)?.scrollIntoView()}
      >
        <Package className="h-4 w-4" aria-hidden /> Xem sản phẩm
      </Button>
    </div>
  );
}
