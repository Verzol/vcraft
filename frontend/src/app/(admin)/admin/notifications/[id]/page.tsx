import type { Metadata } from 'next';
import { NotificationRedirectPage } from '@/components/notifications/notification-redirect-page';

export const metadata: Metadata = {
  title: 'Mở thông báo · Ban Quản lý',
};

/** UC-29 Alt-09 / Alt-10 — Mở trực tiếp thông báo trong Trang quản trị. */
export default async function AdminNotificationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <NotificationRedirectPage id={id} context="admin" />;
}
