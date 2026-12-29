import type { Metadata } from 'next';
import { DemoFastForward } from '@/components/portal/demo-fast-forward';

export const metadata: Metadata = { title: 'Công cụ demo · Ban Quản lý' };

/** Trưởng BQL turns demo mode on, then skips one order's deadline while showing the platform. */
export default function AdminDemoPage() {
  return <DemoFastForward />;
}
