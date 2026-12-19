import type { Metadata } from 'next';
import { LotPage } from '@/components/portal/lots/lot-page';

export const metadata: Metadata = { title: 'Chi tiết lô sản xuất · Kênh Xưởng' };

export default async function SellerLotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LotPage key={id} id={id} />;
}
