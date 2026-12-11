import type { Metadata } from 'next';
import { ApplicationsList } from '@/components/portal/moderation/applications-list';

export const metadata: Metadata = { title: 'Duyệt hồ sơ xưởng · Ban Quản lý' };

/** UC-02 — Kiểm duyệt hồ sơ bán hàng (danh sách). Owner: Giang Tuấn Minh. */
export default function AdminModerationPage() {
  return <ApplicationsList />;
}
