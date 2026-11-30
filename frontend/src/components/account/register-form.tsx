'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Checkbox } from '@/components/arc/checkbox/checkbox';
import { Input } from '@/components/arc/input/input';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { useAuth, type CurrentUserProfile } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import { AuthMessage, EMAIL_PATTERN, RegisterMessage, isValidPassword } from '@/lib/auth-messages';
import { afterLoginPath, safeNextPath } from '@/lib/auth-redirect';
import { AuthShell } from './auth-shell';
import { PasswordField } from './password-field';

type Field = 'fullName' | 'email' | 'password' | 'confirmPassword' | 'acceptTerms';
type FieldErrors = Partial<Record<Field, string>>;

/** Server code → the field its message belongs under (UC-03 Error Messages, all Inline). */
const FIELD_BY_CODE: Record<string, Field> = {
  'ERR-UC03-01': 'email',
  'ERR-UC03-02': 'password',
  'ERR-UC03-03': 'confirmPassword',
  'ERR-UC03-05': 'acceptTerms',
};
const EMAIL_TAKEN = 'ERR-UC03-01';
const SYSTEM_ERROR = 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.'; // ERR-SYS-04

/** Every rule of UC-03 Data Fields, shown under each field at once. */
function validate(form: { fullName: string; email: string; password: string; confirmPassword: string; acceptTerms: boolean }) {
  const errors: FieldErrors = {};
  if (!form.fullName.trim()) errors.fullName = RegisterMessage.invalidInfo;
  if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = RegisterMessage.invalidInfo;
  if (!isValidPassword(form.password)) errors.password = RegisterMessage.weakPassword;
  if (form.confirmPassword !== form.password || !form.confirmPassword) errors.confirmPassword = RegisterMessage.passwordMismatch;
  if (!form.acceptTerms) errors.acceptTerms = RegisterMessage.termsNotAccepted;
  return errors;
}

/**
 * UC-03 main flow, steps 1-6. The API repeats every check and answers with the same codes.
 * `?next=` brings the new Buyer back to what they were doing (BR-5).
 */
export function RegisterForm() {
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get('next'));
  const { user, loading, refresh } = useAuth();
  const { toast } = useToastStack();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [emailTaken, setEmailTaken] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const redirected = useRef(false);

  // Alt-06: an already signed-in visitor goes straight on, like UC-04 Alt-11.
  useEffect(() => {
    if (loading || !user || submitting || redirected.current) return;
    redirected.current = true; // StrictMode runs effects twice; one toast only.
    toast({ type: 'info', title: AuthMessage.alreadySignedIn });
    router.replace(afterLoginPath(user, next));
  }, [loading, user, submitting, next, router, toast]);

  const setters: Record<Exclude<Field, 'acceptTerms'>, (value: string) => void> = {
    fullName: setFullName,
    email: setEmail,
    password: setPassword,
    confirmPassword: setConfirmPassword,
  };

  /** Editing a field clears its own message; the rest stay until the next submit. */
  function onEdit(field: Exclude<Field, 'acceptTerms'>, value: string) {
    setters[field](value);
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (field === 'email') setEmailTaken(false);
    if (formError) setFormError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate({ fullName, email, password, confirmPassword, acceptTerms });
    setErrors(found);
    setEmailTaken(false);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const profile = await apiFetch<CurrentUserProfile>('/auth/register', {
        method: 'POST',
        body: { fullName: fullName.trim(), email: email.trim(), password, confirmPassword, acceptTerms },
      });
      // Step 5 (BR-5): the guest cart stays in this browser; merging into the account cart comes with UC-30.
      await refresh();
      toast({ type: 'success', title: AuthMessage.welcomeNew(profile.fullName) });
      router.replace(afterLoginPath(profile, next));
    } catch (err) {
      // Expected "Thất bại": keep what was typed except the passwords.
      setPassword('');
      setConfirmPassword('');
      const field = err instanceof ApiError ? (FIELD_BY_CODE[err.code] ?? fieldFromDetails(err)) : undefined;
      if (err instanceof ApiError && field) {
        setErrors({ [field]: err.message });
        setEmailTaken(err.code === EMAIL_TAKEN);
      } else {
        setFormError(err instanceof ApiError ? err.message : SYSTEM_ERROR);
      }
      setSubmitting(false);
    }
  }

  if ((loading || user) && !submitting) return <div className="min-h-[60vh]" />;

  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login';

  return (
    <AuthShell title="Tạo tài khoản" subtitle="Mua đồ mây tre đan tận xưởng Phú Vinh.">
      <form noValidate onSubmit={onSubmit} className="mt-8 flex flex-col gap-5">
        <Alert open={formError !== null} tone="danger" title={formError ?? ''} />
        <Input
          label="Họ tên"
          name="fullName"
          autoComplete="name"
          maxLength={100}
          value={fullName}
          onChange={(e) => onEdit('fullName', e.target.value)}
          error={errors.fullName}
        />
        <div className="flex flex-col gap-1.5">
          <Input
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            maxLength={100}
            value={email}
            onChange={(e) => onEdit('email', e.target.value)}
            error={errors.email}
          />
          {emailTaken && (
            <Link href={loginHref} className="self-start text-[14px] font-medium text-[var(--brand-bamboo)] hover:underline">
              Đăng nhập bằng email này
            </Link>
          )}
        </div>
        <PasswordField
          label="Mật khẩu"
          name="password"
          autoComplete="new-password"
          maxLength={64}
          value={password}
          onChange={(e) => onEdit('password', e.target.value)}
          description={errors.password ? undefined : 'Từ 8 đến 64 ký tự, gồm cả chữ và số.'}
          error={errors.password}
        />
        <PasswordField
          label="Nhập lại mật khẩu"
          name="confirmPassword"
          autoComplete="new-password"
          maxLength={64}
          value={confirmPassword}
          onChange={(e) => onEdit('confirmPassword', e.target.value)}
          error={errors.confirmPassword}
        />
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <Checkbox
              id="accept-terms"
              checked={acceptTerms}
              onCheckedChange={(checked) => {
                setAcceptTerms(checked === true);
                if (errors.acceptTerms) setErrors((prev) => ({ ...prev, acceptTerms: undefined }));
              }}
              aria-invalid={errors.acceptTerms ? true : undefined}
              aria-describedby={errors.acceptTerms ? 'accept-terms-error' : undefined}
              aria-labelledby="accept-terms-label"
            />
            <label id="accept-terms-label" htmlFor="accept-terms" className="cursor-pointer text-[14.5px] text-[var(--text-secondary)]">
              Tôi đồng ý với{' '}
              <Link href="/terms" target="_blank" className="font-medium text-[var(--brand-bamboo)] hover:underline">
                Điều khoản sử dụng
              </Link>
            </label>
          </div>
          {errors.acceptTerms && (
            <p id="accept-terms-error" role="alert" className="text-[13.5px] text-[var(--status-danger-fg)]">
              {errors.acceptTerms}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" loading={submitting} className="w-full">
          Tạo tài khoản
        </Button>
      </form>

      <p className="mt-6 text-center text-[15px] text-[var(--text-secondary)]">
        Đã có tài khoản?{' '}
        <Link href={loginHref} className="font-medium text-[var(--brand-bamboo)] hover:underline">
          Đăng nhập
        </Link>
      </p>
    </AuthShell>
  );
}

/** ERR-UC03-04 covers name and email; the API says which in `details.field`. */
function fieldFromDetails(err: ApiError): Field | undefined {
  const field = err.details?.field;
  return field === 'fullName' || field === 'email' ? field : undefined;
}
