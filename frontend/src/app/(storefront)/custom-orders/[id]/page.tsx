import type { Metadata } from 'next';
import { BuyerArea } from '@/components/storefront/rfq/buyer-ui';
import { CustomOrderDetail } from '@/components/storefront/rfq/custom-order-detail';

export const metadata: Metadata = { title: 'Chi tiết đơn đặt riêng' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <BuyerArea>
      <CustomOrderDetail key={id} id={id} />
    </BuyerArea>
  );
}
