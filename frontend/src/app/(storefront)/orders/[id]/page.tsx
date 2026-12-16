import type { Metadata } from 'next';
import { AuthGate } from '@/components/account/area-gate';
import { OrderDetail } from '@/components/order/order-detail';

export const metadata: Metadata = { title: 'Chi tiết đơn mua' };

/** UC-32 step 8, Alt-05 — Chi tiết đơn mua. Owner: Giang Tuấn Minh. */
export default async function MyOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthGate disallowAdmin>
      <div className="mx-auto max-w-[var(--page-max)] px-4 pb-10 pt-6 sm:px-6">
        <OrderDetail id={id} role="buyer" />
      </div>
    </AuthGate>
  );
}
