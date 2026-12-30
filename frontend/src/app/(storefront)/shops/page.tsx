import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/layout/loading-state';
import { Breadcrumbs } from '@/components/storefront/breadcrumbs';
import { ShopDirectory } from '@/components/storefront/shop/shop-directory';

export const metadata: Metadata = {
  title: 'Xưởng nghề Phú Vinh',
  description: 'Tìm xưởng mây tre đan ở làng nghề Phú Vinh theo tên, loại sản phẩm và giờ đón khách.',
};

/** UC-08 steps 1-3. */
export default function ShopsPage() {
  return (
    <div className="mx-auto flex max-w-[var(--page-max)] flex-col gap-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Trang chủ', href: '/' }, { label: 'Xưởng nghề' }]} />
      <header>
        <h1 className="font-display text-[28px] font-bold text-[var(--text-primary)] sm:text-[34px]">
          Xưởng nghề Phú Vinh
        </h1>
        <p className="mt-1.5 max-w-2xl text-[15px] text-[var(--text-secondary)]">
          Tìm xưởng theo tên hoặc loại sản phẩm, xem xưởng nào đang đón khách.
        </p>
      </header>
      <Suspense fallback={<LoadingState label="Đang tải danh sách xưởng..." />}>
        <ShopDirectory />
      </Suspense>
    </div>
  );
}
