import type { Metadata } from 'next';
import { WishlistPage } from '@/components/storefront/wishlist-page';

export const metadata: Metadata = {
  title: 'Yêu thích',
  description: 'Những sản phẩm mây tre đan bạn đã lưu trên vCraft.',
};

export default function Page() {
  return <WishlistPage />;
}
