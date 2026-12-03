import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Phân loại sản phẩm · Ban Quản lý' };

/** Placeholder for UC-12 (Step 1.2, PIC: Hưng Phan). */
export default function AdminCategoriesPage() {
  return (
    <PortalPlaceholder
      title="Phân loại sản phẩm"
      description="Quản lý danh mục sản phẩm mây tre đan và thuộc tính lọc trên toàn sàn."
      emptyTitle="Khu vực phân loại sản phẩm đang chuẩn bị"
      emptyDescription="Danh sách danh mục và cấu hình phân loại (UC-12) sẽ hiển thị tại đây."
    />
  );
}
