import type { Metadata } from 'next';
import { AuthGate } from '@/components/account/area-gate';
import { NotificationsPage } from '@/components/notifications/notifications-page';
import { buildAreaUrl } from '@/lib/area-url';

export const metadata: Metadata = {
  title: 'Thông báo',
};

/** UC-29 Alt-01 / Alt-11 — Trang Thông báo ở Khu mua hàng (Admin chuyển sang /admin/notifications). */
export default function StorefrontNotificationsPage() {
  return (
    <AuthGate redirectAdminTo={buildAreaUrl('ADMIN', '/notifications')}>
      <NotificationsPage context="storefront" />
    </AuthGate>
  );
}
