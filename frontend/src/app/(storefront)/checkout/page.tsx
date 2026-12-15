import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CheckoutPage } from '@/components/storefront/checkout/checkout-page';

export const metadata: Metadata = { title: 'Thanh toán' };

/** UC-31 — Thanh toán. Owner: Giang Tuấn Minh. */
export default function Page() {
  return (
    <Suspense>
      <CheckoutPage />
    </Suspense>
  );
}
