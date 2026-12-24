import type { Metadata } from 'next';
import { ShopProfileForm } from '@/components/seller/shop/shop-profile-form';

export const metadata: Metadata = { title: 'Hồ sơ gian hàng · Kênh Xưởng' };

/** UC-07 Quản lý thông tin gian hàng. UC-13 (trạng thái gian hàng) adds its section here later. */
export default function SellerShopPage() {
  return <ShopProfileForm />;
}
