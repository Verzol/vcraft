import type { Metadata } from 'next';
import { OrderResult } from '@/components/storefront/checkout/order-result';

export const metadata: Metadata = { title: 'Kết quả đặt hàng' };

/** UC-31 step 7 — Kết quả đặt hàng. Owner: Giang Tuấn Minh. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderResult orderId={id} />;
}
