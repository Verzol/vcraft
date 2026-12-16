import type { Metadata } from 'next';
import { OrderDetail } from '@/components/order/order-detail';

export const metadata: Metadata = { title: 'Chi tiết đơn · Kênh Xưởng' };

/** UC-32 step 3-7, Alt-01, Alt-02 — Chi tiết đơn bán hàng. Owner: Giang Tuấn Minh. */
export default async function SellerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderDetail id={id} role="seller" />;
}
