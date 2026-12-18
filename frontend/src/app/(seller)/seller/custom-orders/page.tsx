import type { Metadata } from 'next';
import { SellerList } from '@/components/portal/quotation/seller-list';

export const metadata: Metadata = { title: 'Đơn đặt riêng · Kênh Xưởng' };

export default function SellerCustomOrdersPage() {
  return <SellerList kind="custom-orders" />;
}
