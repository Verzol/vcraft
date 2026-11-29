import type { Metadata } from 'next';
import { CartPage } from '@/components/storefront/cart-page';

export const metadata: Metadata = {
  title: 'Giỏ hàng',
  description: 'Giỏ hàng vCraft: chọn món của từng xưởng làng Phú Vinh rồi thanh toán.',
};

/** UC-30 — Giỏ hàng. Owner: Giang Tuấn Minh. */
export default function Page() {
  return <CartPage />;
}
