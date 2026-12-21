import type { Metadata } from 'next';
import { CustomOrderDetail } from '@/components/storefront/rfq/custom-order-detail';

export const metadata: Metadata = { title: 'Chi tiết đơn đặt riêng' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  return <CustomOrderDetail key={id} id={id} journalOpen={tab === 'journal'} />;
}
