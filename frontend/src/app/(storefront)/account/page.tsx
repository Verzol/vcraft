import type { Metadata } from 'next';
import { AccountProfilePage } from '@/components/account/account-profile-page';

export const metadata: Metadata = {
  title: 'Tài khoản của tôi',
};

/** UC-05 — Quản lý thông tin tài khoản trong Khu mua hàng (Admin tự chuyển sang /admin/account). */
export default function AccountPage() {
  return <AccountProfilePage context="storefront" />;
}
