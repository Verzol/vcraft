import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Yêu cầu báo giá · Kênh Xưởng' };

/** Placeholder for UC-19 (Phase 2, PIC: Hưng Phan). */
export default function SellerInvitationsPage() {
  return (
    <PortalPlaceholder
      title="Yêu cầu báo giá"
      description="Tiếp nhận yêu cầu đặt làm riêng từ khách và gửi báo giá chi tiết."
      emptyTitle="Danh sách yêu cầu báo giá đang chuẩn bị"
      emptyDescription="Các lời mời báo giá và phản hồi đặt làm riêng (UC-19) sẽ hiển thị tại đây."
    />
  );
}
