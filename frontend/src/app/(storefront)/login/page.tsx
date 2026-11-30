import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/components/account/login-form';

export const metadata: Metadata = {
  title: 'Đăng nhập',
  description: 'Đăng nhập vCraft để mua hàng, quản lý xưởng hoặc vào Trang quản trị.',
};

/** UC-04 — Đăng nhập. Owner: Giang Tuấn Minh. */
export default function Page() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
