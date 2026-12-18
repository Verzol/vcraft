import type { Metadata } from 'next';
import { BuyerArea } from '@/components/storefront/rfq/buyer-ui';
import { RfqStart } from './rfq-start';

export const metadata: Metadata = {
  title: 'Gửi yêu cầu báo giá',
  description:
    'Mô tả món mây tre cần đặt làm riêng, các xưởng ở Phú Vinh báo giá để bạn so sánh rồi chọn.',
};

export default async function NewRfqPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { targetShopId, sampleProductId } = await searchParams;
  return (
    <BuyerArea>
      <RfqStart targetShopId={targetShopId} sampleProductId={sampleProductId} />
    </BuyerArea>
  );
}
