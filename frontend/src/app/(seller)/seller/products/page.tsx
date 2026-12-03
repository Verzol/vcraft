import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Sản phẩm · Kênh Xưởng' };

/** Placeholder for UC-09 (Step 1.2, PIC: Lê Chi). */
export default function SellerProductsPage() {
  return (
    <PortalPlaceholder
      title="Sản phẩm"
      description="Đăng bán, cập nhật tồn kho, giá bán và trạng thái hiển thị sản phẩm của xưởng."
      emptyTitle="Danh sách sản phẩm đang chuẩn bị"
      emptyDescription="Quản lý danh mục sản phẩm mây tre đan của xưởng (UC-09) sẽ hiển thị tại đây."
    />
  );
}
