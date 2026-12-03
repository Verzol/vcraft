import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Duyệt hồ sơ xưởng · Ban Quản lý' };

/** Placeholder for UC-02 (Step 1.2, PIC: Giang Tuấn Minh). */
export default function AdminModerationPage() {
  return (
    <PortalPlaceholder
      title="Duyệt hồ sơ xưởng"
      description="Kiểm duyệt hồ sơ đăng ký bán hàng, yêu cầu đổi tên/địa chỉ xưởng và xác minh chứng nhận làng nghề."
      emptyTitle="Khu vực duyệt hồ sơ đang chuẩn bị"
      emptyDescription="Danh sách hồ sơ chờ duyệt và yêu cầu đổi thông tin xưởng (UC-02) sẽ hiển thị tại đây."
    />
  );
}
