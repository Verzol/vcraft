import type { Metadata } from 'next';
import { AccountProfilePage } from '@/components/account/account-profile-page';

export const metadata: Metadata = {
  title: 'Tài khoản của tôi',
};

/** UC-05 — Tài khoản của tôi trong Trang quản trị (giữ nguyên Admin PortalShell, BR-5). */
export default function AdminAccountPage() {
  return <AccountProfilePage context="admin" />;
}
