import type { Metadata } from 'next';
import { NotificationsPage } from '@/components/notifications/notifications-page';

export const metadata: Metadata = {
  title: 'Thông báo · Ban Quản lý',
};

/** UC-29 Alt-01 — Trang Thông báo trong Trang quản trị (AdminLayout đã bọc AdminGate). */
export default function AdminNotificationsPage() {
  return <NotificationsPage context="admin" />;
}
