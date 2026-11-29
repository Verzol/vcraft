'use client';

import { PackagePlus } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { useAuth } from '@/components/providers/auth-provider';

/** Placeholder overview. Owner: Lê Chi (UC-07 shop profile, UC-13 opening checklist). */
export default function SellerDashboardPage() {
  const { user } = useAuth();
  return (
    <div>
      <h1 className="text-[28px] font-semibold">
        {user ? `Chào ${user.fullName.split(' ').slice(-1)[0]}` : 'Kênh Xưởng'}
      </h1>
      <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
        Quản lý gian hàng, sản phẩm, lô sản xuất và đơn hàng của xưởng.
      </p>
      <div className="mt-8 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
        <EmptyState
          icon={<PackagePlus size={20} strokeWidth={1.5} />}
          title="Gian hàng chưa có sản phẩm"
          description="Thêm sản phẩm đầu tiên để hoàn thành danh sách việc cần làm trước khi mở gian hàng."
          action={
            <Link
              href="/seller/products"
              className="inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-4 text-sm font-medium text-[var(--cta-fg)]"
            >
              Thêm sản phẩm
            </Link>
          }
        />
      </div>
    </div>
  );
}
