'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Input } from '@/components/arc/input/input';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { useAuth, type CurrentUserProfile } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import { AuthMessage } from '@/lib/auth-messages';
import { afterLoginPath, safeNextPath } from '@/lib/auth-redirect';
import { PasswordField } from './password-field';

interface FieldErrors {
  email?: string;
  password?: string;
}

interface FormError {
  code: string;
  message: string;
}

const INVALID_CREDENTIALS = 'ERR-UC04-01';
/** ERR-SYS-04, shown when the request never reached the API (network down, proxy error). */
const SYSTEM_ERROR: FormError = { code: 'ERR-SYS-04', message: 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.' };

/**
 * UC-04 main flow, steps 1-6. Errors ERR-UC04-01/02/07 come from the API with the BRD message.
 * `?next=` brings the user back to what they were doing (BR-3, Alt-07, Alt-08).
 */
export function LoginForm() {
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get('next'));
  const { user, loading, refresh } = useAuth();
  const { toast } = useToastStack();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<FormError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const redirected = useRef(false);
  // ERR-UC04-01 marks both fields: the message never says which one is wrong (BR-4).
  const credentialsInvalid = formError?.code === INVALID_CREDENTIALS;

  // Precondition: not signed in. An already signed-in visitor goes straight on (Alt-11).
  useEffect(() => {
    if (loading || !user || submitting || redirected.current) return;
    redirected.current = true; // StrictMode runs effects twice; one toast only.
    toast({ type: 'info', title: AuthMessage.alreadySignedIn });
    router.replace(afterLoginPath(user, next));
  }, [loading, user, submitting, next, router, toast]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: FieldErrors = {
      email: email.trim() ? undefined : 'Vui lòng nhập email.',
      password: password ? undefined : 'Vui lòng nhập mật khẩu.',
    };
    setFieldErrors(errors);
    setFormError(null);
    if (errors.email || errors.password) return;

    setSubmitting(true);
    try {
      const profile = await apiFetch<CurrentUserProfile>('/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      // Step 5 (BR-3): merge the guest cart (UC-30) and keep the RFQ draft (UC-18) here once they land.
      await refresh();
      toast({ type: 'success', title: AuthMessage.welcome(profile.fullName) });
      router.replace(afterLoginPath(profile, next));
    } catch (err) {
      // The API already returns the BRD message (ERR-UC04-01/02/07, ERR-SYS-*).
      setFormError(err instanceof ApiError ? { code: err.code, message: err.message } : SYSTEM_ERROR);
      setPassword('');
      setSubmitting(false);
      passwordRef.current?.focus();
    }
  }

  /** Editing either field means the shown error no longer describes what is typed. */
  function onEdit(field: keyof FieldErrors, value: string) {
    if (field === 'email') setEmail(value);
    else setPassword(value);
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    if (formError) setFormError(null);
  }

  // Avoid flashing the form for someone who is about to be redirected.
  if ((loading || user) && !submitting) return <div className="min-h-[60vh]" />;

  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : '/register';

  return (
    <div className="mx-auto w-full max-w-[420px] px-4 py-12 sm:py-16">
      <h1 className="font-display text-[28px] font-bold text-[var(--text-primary)]">Đăng nhập</h1>
      <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
        Một tài khoản cho mua hàng, Kênh Xưởng và Trang quản trị.
      </p>

      <form noValidate onSubmit={onSubmit} className="mt-8 flex flex-col gap-5">
        <Alert open={formError !== null} tone="danger" title={formError?.message ?? ''} />
        <Input
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          maxLength={100}
          value={email}
          onChange={(e) => onEdit('email', e.target.value)}
          error={fieldErrors.email}
          aria-invalid={credentialsInvalid || undefined}
        />
        <PasswordField
          label="Mật khẩu"
          name="password"
          autoComplete="current-password"
          maxLength={64}
          value={password}
          ref={passwordRef}
          onChange={(e) => onEdit('password', e.target.value)}
          error={fieldErrors.password}
          aria-invalid={credentialsInvalid || undefined}
        />
        <Button type="submit" size="lg" loading={submitting} className="w-full">
          Đăng nhập
        </Button>
      </form>

      <p className="mt-6 text-center text-[15px] text-[var(--text-secondary)]">
        Chưa có tài khoản?{' '}
        <Link href={registerHref} className="font-medium text-[var(--brand-bamboo)] hover:underline">
          Đăng ký
        </Link>
      </p>
      {process.env.NODE_ENV !== 'production' && (
        <p className="mt-3 text-center text-sm text-[var(--text-muted)]">
          Dev: <Link href="/dev/login" className="underline">đăng nhập nhanh bằng tài khoản mẫu</Link>
        </p>
      )}
    </div>
  );
}
