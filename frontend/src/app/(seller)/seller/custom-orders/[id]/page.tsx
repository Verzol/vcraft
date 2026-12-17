import type { Metadata } from 'next';
import { CustomOrderDetail } from '@/components/portal/quotation/custom-order-detail';

export const metadata: Metadata = { title: 'Chi tiết đơn đặt riêng · Kênh Xưởng' };

export default async function SellerCustomOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CustomOrderDetail key={id} id={id} />;
}
