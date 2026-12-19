import type { Metadata } from 'next';
import { LotsList } from '@/components/portal/lots/lots-list';

export const metadata: Metadata = { title: 'Lô sản xuất & mã QR · Kênh Xưởng' };

export default function SellerLotsPage() {
  return <LotsList />;
}
