import { AuthLayout } from '@/components/account/auth-shell';

/** /login and /register share this frame, so the photo panel keeps running between them. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}
