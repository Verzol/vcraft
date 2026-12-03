import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Lô sản xuất & mã QR · Kênh Xưởng' };

/** Placeholder for UC-14..16 (Step 1.2, PIC: Hưng Phan). */
export default function SellerLotsPage() {
  return (
    <PortalPlaceholder
      title="Lô sản xuất & mã QR"
      description="Tạo lô sản xuất, ghi nhật ký công đoạn đan và tải hoặc in mã QR truy xuất nguồn gốc."
      emptyTitle="Quản lý lô sản xuất đang chuẩn bị"
      emptyDescription="Danh sách lô đan và mã QR truy xuất nguồn gốc (UC-14, UC-15, UC-16) sẽ hiển thị tại đây."
    />
  );
}
