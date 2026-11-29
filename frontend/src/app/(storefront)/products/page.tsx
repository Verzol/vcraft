import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CatalogBrowser } from '@/components/storefront/catalog-browser';

export const metadata: Metadata = {
  title: 'Sản phẩm mây tre đan',
  description:
    'Khám phá và lọc đèn mây tre, khay trà, giỏ đan tay và nội thất mây tre trực tiếp từ các xưởng làng nghề Phú Vinh.',
};

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[var(--page-max)] px-4 py-12 sm:px-6">
          <div className="h-32 animate-pulse rounded-[24px] bg-[var(--bg-subtle)]" />
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="h-80 animate-pulse rounded-[var(--radius-md)] bg-[var(--bg-subtle)]" />
            ))}
          </div>
        </div>
      }
    >
      <CatalogBrowser />
    </Suspense>
  );
}
