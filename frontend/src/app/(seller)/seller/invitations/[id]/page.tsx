import type { Metadata } from 'next';
import { InvitationDetail } from '@/components/portal/quotation/invitation-detail';

export const metadata: Metadata = { title: 'Chi tiết yêu cầu báo giá · Kênh Xưởng' };

export default async function SellerInvitationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InvitationDetail key={id} id={id} />;
}
