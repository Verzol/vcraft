import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Giám sát giao dịch · Ban Quản lý' };

/** Placeholder for UC-35 (Phase 2, PIC: Lê Chi). */
export default function AdminMonitorPage() {
  return (
    <PortalPlaceholder
      title="Giám sát giao dịch"
      description="Thống kê tổng quan và tra cứu đơn mua hàng, đơn đặt riêng và yêu cầu báo giá (chỉ đọc)."
      emptyTitle="Khu vực giám sát giao dịch đang chuẩn bị"
      emptyDescription="Báo cáo thống kê và bảng tra cứu giao dịch toàn hệ thống (UC-35) sẽ hiển thị tại đây."
    />
  );
}
