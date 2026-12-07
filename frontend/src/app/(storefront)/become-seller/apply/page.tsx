import type { Metadata } from 'next';
import { AuthGate } from '@/components/account/area-gate';
import { SellerApplicationForm } from '@/components/storefront/seller/seller-application-form';

export const metadata: Metadata = {
  title: 'Hồ sơ bán hàng',
};

/** UC-01 steps 2-7: signed-in buyers only; guests go to sign-in and come back here (Alt-01). */
export default function SellerApplicationPage() {
  return (
    <AuthGate disallowAdmin>
      <SellerApplicationForm />
    </AuthGate>
  );
}
