'use client';

import { Inbox } from 'lucide-react';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { useAuth } from '@/components/providers/auth-provider';

/** Placeholder overview. Owners: Giang Tuấn Minh (UC-02, UC-34), Lê Chi (UC-35). */
export default function AdminDashboardPage() {
  const { user } = useAuth();
  return (
    <div>
      <h1 className="text-[28px] font-semibold">Ban Quản lý làng nghề</h1>
      <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
        {user ? `Đăng nhập với ${user.email}.` : 'Duyệt hồ sơ xưởng, phân loại, tin tức và giám sát giao dịch.'}
      </p>
      <div className="mt-8 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
        <EmptyState
          icon={<Inbox size={20} strokeWidth={1.5} />}
          title="Không có hồ sơ chờ duyệt"
          description="Hồ sơ mở gian hàng và yêu cầu đổi địa chỉ mới sẽ xuất hiện ở đây."
        />
      </div>
    </div>
  );
}
