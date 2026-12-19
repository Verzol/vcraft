import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/layout/loading-state';
import { ModerationHub } from '@/components/portal/moderation/moderation-hub';

export const metadata: Metadata = { title: 'Kiểm duyệt · Ban Quản lý' };

/** UC-02 — Kiểm duyệt: hồ sơ bán hàng, đổi thông tin xưởng, chứng nhận. Owner: Giang Tuấn Minh. */
export default function AdminModerationPage() {
  return (
    <Suspense fallback={<LoadingState size="section" label="Đang tải..." />}>
      <ModerationHub />
    </Suspense>
  );
}
