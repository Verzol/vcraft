import type { Metadata } from 'next';
import { OrderList } from '@/components/order/order-list';

export const metadata: Metadata = { title: 'Đơn bán hàng · Kênh Xưởng' };

/** UC-32 step 1-2 — Đơn bán hàng. Owner: Giang Tuấn Minh. Custom orders (UC-22) join later. */
export default function SellerOrdersPage() {
  return (
    <OrderList
      role="seller"
      title="Đơn bán hàng"
      description="Xác nhận đơn mới trong 3 ngày, chuẩn bị, giao và xác nhận đã thu tiền COD."
      titleClass="font-display text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
    />
  );
}
