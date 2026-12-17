import type { Metadata } from 'next';
import { SellerList } from '@/components/portal/quotation/seller-list';

export const metadata: Metadata = { title: 'Yêu cầu báo giá · Kênh Xưởng' };

export default function SellerInvitationsPage() {
  return <SellerList kind="invitations" />;
}
