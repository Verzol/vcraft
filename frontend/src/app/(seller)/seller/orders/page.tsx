import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Đơn hàng · Kênh Xưởng' };

/** Placeholder for UC-22 & UC-32 (Phase 2, PIC: Minh & Hưng). */
export default function SellerOrdersPage() {
  return (
    <PortalPlaceholder
      title="Đơn hàng"
      description="Theo dõi và cập nhật tiến độ xử lý đơn mua hàng có sẵn và đơn đặt làm riêng."
      emptyTitle="Danh sách đơn hàng đang chuẩn bị"
      emptyDescription="Quản lý đơn mua hàng và đơn đặt riêng của xưởng (UC-22, UC-32) sẽ hiển thị tại đây."
    />
  );
}
