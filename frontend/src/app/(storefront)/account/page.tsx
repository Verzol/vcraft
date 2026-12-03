import type { Metadata } from 'next';
import { AccountProfilePage } from '@/components/account/account-profile-page';
import { AuthGate } from '@/components/account/area-gate';
import { buildAreaUrl } from '@/lib/area-url';

export const metadata: Metadata = {
  title: 'Tài khoản của tôi',
};

/** UC-05 — Quản lý thông tin tài khoản trong Khu mua hàng (Admin tự chuyển sang /admin/account). */
export default function AccountPage() {
  return (
    <AuthGate redirectAdminTo={buildAreaUrl('ADMIN', '/account')}>
      <AccountProfilePage context="storefront" />
    </AuthGate>
  );
}
