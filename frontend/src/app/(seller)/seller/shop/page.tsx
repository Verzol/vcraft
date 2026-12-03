import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Hồ sơ gian hàng · Kênh Xưởng' };

/** Placeholder for UC-07 & UC-13 (Step 1.2, PIC: Lê Chi). */
export default function SellerShopPage() {
  return (
    <PortalPlaceholder
      title="Hồ sơ gian hàng"
      description="Cập nhật giới thiệu xưởng, ảnh không gian, chứng nhận và trạng thái hoạt động của gian hàng."
      emptyTitle="Hồ sơ gian hàng đang chuẩn bị"
      emptyDescription="Biểu mẫu quản lý thông tin gian hàng và chứng nhận xưởng (UC-07, UC-13) sẽ hiển thị tại đây."
    />
  );
}
