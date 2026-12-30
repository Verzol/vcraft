import { Store } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/arc/empty-state/empty-state';

/** ERR-UC08-01 (UC-08 Alt-02). */
export default function ShopNotFound() {
  return (
    <div className="mx-auto max-w-[var(--page-max)] px-4 py-16 sm:px-6">
      <EmptyState
        icon={<Store size={20} />}
        title="Gian hàng này chưa mở hoặc không tồn tại."
        description="Bạn có thể xem các xưởng khác trong làng."
        action={
          <Link
            href="/shops"
            className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-5 font-medium text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
          >
            Về danh sách xưởng
          </Link>
        }
      />
    </div>
  );
}
