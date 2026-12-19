import type { Metadata } from 'next';
import { CategoriesManager } from '@/components/portal/categories-manager';

export const metadata: Metadata = { title: 'Phân loại sản phẩm · Ban Quản lý' };

export default function AdminCategoriesPage() {
  return <CategoriesManager />;
}
