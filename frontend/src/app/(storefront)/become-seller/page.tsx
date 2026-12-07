import type { Metadata } from 'next';
import { BecomeSeller } from '@/components/storefront/seller/become-seller';

export const metadata: Metadata = {
  title: 'Bán hàng cùng vCraft',
  description: 'Hộ làm nghề tại làng Phú Vinh gửi hồ sơ để mở gian hàng mây tre trên vCraft.',
};

/** UC-01 step 1 (intro, open to guests) and step 8 (Trạng thái hồ sơ once sent). */
export default function BecomeSellerPage() {
  return <BecomeSeller />;
}
