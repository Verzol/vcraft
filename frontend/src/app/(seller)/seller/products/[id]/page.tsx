import type { Metadata } from 'next';
import { EditProduct } from '@/components/seller/products/product-form';

export const metadata: Metadata = { title: 'Sửa sản phẩm · Kênh Xưởng' };

/** UC-09 Alt-04, Alt-11. */
export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditProduct key={id} id={encodeURIComponent(id)} />;
}
