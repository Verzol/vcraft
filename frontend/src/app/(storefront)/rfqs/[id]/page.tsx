import type { Metadata } from 'next';
import { BuyerArea } from '@/components/storefront/rfq/buyer-ui';
import { RfqDetail } from '@/components/storefront/rfq/rfq-detail';

export const metadata: Metadata = { title: 'Chi tiết yêu cầu báo giá' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <BuyerArea>
      <RfqDetail key={id} id={id} />
    </BuyerArea>
  );
}
