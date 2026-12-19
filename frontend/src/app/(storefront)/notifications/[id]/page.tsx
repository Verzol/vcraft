import type { Metadata } from 'next';
import { AuthGate } from '@/components/account/area-gate';
import { NotificationRedirectPage } from '@/components/notifications/notification-redirect-page';
import { buildAreaUrl } from '@/lib/area-url';

export const metadata: Metadata = {
  title: 'Mở thông báo',
};

/** UC-29 Alt-09 / Alt-10 — Mở trực tiếp thông báo ở Khu mua hàng (Admin chuyển sang /admin/notifications/:id). */
export default async function StorefrontNotificationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <AuthGate redirectAdminTo={buildAreaUrl('ADMIN', `/notifications/${encodeURIComponent(id)}`)}>
      <NotificationRedirectPage id={id} context="storefront" />
    </AuthGate>
  );
}
