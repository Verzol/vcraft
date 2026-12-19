import type { Metadata } from 'next';
import { AuthGate } from '@/components/account/area-gate';
import { OrderList } from '@/components/order/order-list';

export const metadata: Metadata = { title: 'Đơn mua của tôi' };

/** UC-32 Alt-05 — Đơn mua của tôi. Owner: Giang Tuấn Minh. */
export default function MyOrdersPage() {
  return (
    <AuthGate disallowAdmin>
      <div className="mx-auto max-w-[var(--page-max)] px-4 pb-10 pt-6 sm:px-6">
        <OrderList
          role="buyer"
          title="Đơn mua của tôi"
          titleClass="font-display text-[28px] font-bold"
        />
      </div>
    </AuthGate>
  );
}
