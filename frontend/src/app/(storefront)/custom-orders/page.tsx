import type { Metadata } from 'next';
import { BuyerArea } from '@/components/storefront/rfq/buyer-ui';
import { BuyerList } from '@/components/storefront/rfq/buyer-list';

export const metadata: Metadata = { title: 'Đơn đặt riêng' };

export default function Page() {
  return (
    <BuyerArea>
      <BuyerList kind="custom-orders" />
    </BuyerArea>
  );
}
