import type { Metadata } from 'next';
import { AdminAccountsManager } from '@/components/portal/admin-accounts-manager';

export const metadata: Metadata = {
  title: 'Quản trị viên · Ban Quản lý',
  description: 'Quản lý tài khoản và phân quyền quản trị viên Ban Quản lý làng nghề Phú Vinh.',
};

/** UC-34 — Quản lý tài khoản và phân quyền quản trị viên. Owner: Giang Tuấn Minh. */
export default function AdminAccountsPage() {
  return <AdminAccountsManager />;
}
