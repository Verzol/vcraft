import type { Metadata } from 'next';
import { ProductForm } from '@/components/seller/products/product-form';

export const metadata: Metadata = { title: 'Thêm sản phẩm · Kênh Xưởng' };

/** UC-09 Main Flow. */
export default function NewProductPage() {
  return <ProductForm />;
}
