import type { Metadata } from 'next';
import { ShopChangeReview } from '@/components/portal/moderation/shop-change-review';

export const metadata: Metadata = { title: 'Đổi thông tin xưởng · Ban Quản lý' };

/** UC-02 Alt-05 — Chi tiết yêu cầu đổi tên, địa chỉ xưởng. Owner: Giang Tuấn Minh. */
export default async function ShopChangePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ShopChangeReview id={id} />;
}
