import type { Metadata } from 'next';
import { AccountProfilePage } from '@/components/account/account-profile-page';

export const metadata: Metadata = {
  title: 'Tài khoản của tôi',
};

/** UC-05 — Tài khoản của tôi trong Kênh Xưởng (giữ nguyên Seller PortalShell, BR-2). */
export default function SellerAccountPage() {
  return <AccountProfilePage context="seller" />;
}
