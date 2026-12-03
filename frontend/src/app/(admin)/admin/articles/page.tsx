import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Tin làng nghề · Ban Quản lý' };

/** Placeholder for UC-27 (Phase 2, PIC: Lê Chi). */
export default function AdminArticlesPage() {
  return (
    <PortalPlaceholder
      title="Tin làng nghề"
      description="Soạn thảo, đăng tải và quản lý bài viết tin tức cộng đồng làng nghề Phú Vinh."
      emptyTitle="Khu vực tin làng nghề đang chuẩn bị"
      emptyDescription="Danh sách bài viết và trình biên tập tin cộng đồng (UC-27) sẽ hiển thị tại đây."
    />
  );
}
