import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/layout/loading-state';
import { ProductList } from '@/components/seller/products/product-list';

export const metadata: Metadata = { title: 'Sản phẩm · Kênh Xưởng' };

/** UC-09 Quản lý sản phẩm: danh sách. */
export default function SellerProductsPage() {
  return (
    <Suspense fallback={<LoadingState size="section" />}>
      <ProductList />
    </Suspense>
  );
}
