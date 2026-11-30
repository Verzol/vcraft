import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterForm } from '@/components/account/register-form';

export const metadata: Metadata = {
  title: 'Tạo tài khoản',
  description: 'Tạo tài khoản vCraft để mua đồ mây tre đan tận xưởng Phú Vinh.',
};

/** UC-03 — Đăng ký tài khoản mua hàng. Owner: Giang Tuấn Minh. */
export default function Page() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
