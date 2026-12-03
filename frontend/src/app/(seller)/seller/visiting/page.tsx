import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/portal/portal-placeholder';

export const metadata: Metadata = { title: 'Vị trí & giờ đón khách · Kênh Xưởng' };

/** Placeholder for UC-25 (Step 1.2, PIC: Lê Chi). */
export default function SellerVisitingPage() {
  return (
    <PortalPlaceholder
      title="Vị trí & giờ đón khách"
      description="Ghim vị trí xưởng trên bản đồ làng nghề Phú Vinh và cấu hình lịch đón khách tham quan."
      emptyTitle="Cấu hình bản đồ & lịch đón khách đang chuẩn bị"
      emptyDescription="Thiết lập tọa độ ghim và khung giờ đón khách tại xưởng (UC-25) sẽ hiển thị tại đây."
    />
  );
}
