'use client';

import { ArrowUpRight, Check, Circle, Copy, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PasswordField } from '@/components/account/password-field';
import { Alert } from '@/components/arc/alert/alert';
import { Avatar } from '@/components/arc/avatar/avatar';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Input } from '@/components/arc/input/input';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  useAuth,
  type AccountType,
  type CurrentUserProfile,
  type PermissionGroup,
} from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import { buildAreaUrl } from '@/lib/area-url';
import { passwordRules } from '@/lib/auth-messages';
import { isAdmin, loginHref } from '@/lib/auth-redirect';

export type AccountContext = 'storefront' | 'seller' | 'admin';

const VN_PHONE_PATTERN = /^0\d{9}$/;

const ROLE_LABEL: Record<AccountType, string> = {
  BUYER: 'Khách mua',
  ARTISAN: 'Nghệ nhân',
  ADMIN: 'Ban quản lý',
  SUPER_ADMIN: 'Trưởng BQL',
};

const ROLE_TONE: Record<AccountType, 'neutral' | 'warning' | 'info'> = {
  BUYER: 'neutral',
  ARTISAN: 'warning',
  ADMIN: 'info',
  SUPER_ADMIN: 'info',
};

const PERMISSION_LABEL: Record<PermissionGroup, string> = {
  MODERATION_CATALOG: 'Kiểm duyệt & Danh mục',
  NEWS: 'Tin tức cộng đồng',
  TRANSACTION_MONITORING: 'Giám sát giao dịch',
};

const ERR_INVALID_INFO = 'Vui lòng nhập họ tên và số điện thoại hợp lệ (10 chữ số).';
const ERR_INVALID_NEW_PASSWORD =
  'Mật khẩu mới cần từ 8 đến 64 ký tự, gồm cả chữ và số, và nhập lại phải trùng khớp.';

function isValidNewPassword(password: string): boolean {
  return passwordRules(password).every((rule) => rule.met);
}

function errorField(err: unknown): string | undefined {
  if (!(err instanceof ApiError) || !err.details || typeof err.details !== 'object') return undefined;
  const field = (err.details as { field?: unknown }).field;
  return typeof field === 'string' ? field : undefined;
}

/**
 * UC-05 — Tài khoản của tôi: dùng chung trên 3 khu vực (Storefront `/account`, Seller `/seller/account`,
 * Admin `/admin/account`). Bố cục 2 cột cố định: trái là thông tin nhận diện/chỉ đọc, phải là Arc Tabs
 * và form chỉnh sửa (hết lặp email, hết lệch cao/thấp, không co giãn khung khi đổi tab).
 */
export function AccountProfilePage({ context = 'storefront' }: { context?: AccountContext }) {
  const { user, loading, refresh } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');

  // Lifted profile draft so switching tabs never loses unsaved edits.
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [seededUserKey, setSeededUserKey] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'security') setActiveTab('security');
  }, []);

  useEffect(() => {
    if (!user) return;
    const key = `${user.id}:${user.fullName}:${user.phone ?? ''}`;
    if (key !== seededUserKey) {
      setFullName(user.fullName);
      setPhone(user.phone ?? '');
      setSeededUserKey(key);
    }
  }, [user, seededUserKey]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      if (context === 'storefront') router.replace(loginHref('/account'));
      return;
    }
    // Admin stays inside Admin PortalShell even if they type `/account` directly (BR-5, AC-10).
    if (context === 'storefront' && isAdmin(user)) {
      const target = buildAreaUrl('ADMIN', '/account');
      if (target.startsWith('http')) {
        window.location.assign(target);
      } else {
        router.replace(target);
      }
    }
  }, [loading, user, context, router]);

  const initialPhone = user?.phone ?? '';
  const isDirty = Boolean(
    user && (fullName.trim() !== user.fullName || phone.trim() !== initialPhone),
  );

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const containerClass =
    context === 'storefront'
      ? 'mx-auto w-full max-w-[960px] px-4 py-8 sm:px-6'
      : 'mx-auto w-full max-w-[960px]';

  if (loading || !user || (context === 'storefront' && isAdmin(user))) {
    return (
      <div className={containerClass} aria-busy="true">
        <Skeleton lines={5} label="Đang tải thông tin tài khoản" />
      </div>
    );
  }

  function handleTabChange(next: string) {
    const tab = next === 'security' ? 'security' : 'profile';
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (tab === 'security') url.searchParams.set('tab', 'security');
      else url.searchParams.delete('tab');
      window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    }
  }

  return (
    <div className={containerClass}>
      <section className="grid overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] md:grid-cols-[296px_minmax(0,1fr)]">
        <AccountSummaryRail user={user} />

        <div className="flex min-w-0 flex-col bg-[var(--bg-surface)]">
          <div className="border-b border-[var(--border-subtle)] px-6 py-4">
            <Tabs value={activeTab} onValueChange={handleTabChange}>
              <TabsList aria-label="Mục cài đặt tài khoản">
                <TabsTrigger value="profile">
                  <span className="inline-flex items-center gap-2">
                    Hồ sơ cá nhân
                    {isDirty && (
                      <span
                        aria-label="Có thay đổi chưa lưu"
                        className="h-1.5 w-1.5 rounded-full bg-[var(--brand-rattan)]"
                      />
                    )}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="security">Mật khẩu &amp; Bảo mật</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div role="tabpanel" className="flex flex-1 flex-col md:min-h-[460px]">
            {activeTab === 'profile' ? (
              <ProfileSettingsPanel
                user={user}
                fullName={fullName}
                phone={phone}
                isDirty={isDirty}
                onChangeFullName={setFullName}
                onChangePhone={setPhone}
                onReset={() => {
                  setFullName(user.fullName);
                  setPhone(initialPhone);
                }}
                onSaved={refresh}
              />
            ) : (
              <SecuritySettingsPanel />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/** Left read-only summary rail: identity, locked email, and role/permission context. */
function AccountSummaryRail({ user }: { user: CurrentUserProfile }) {
  const [emailCopied, setEmailCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText(user.email);
      setEmailCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setEmailCopied(false), 1500);
    } catch {
      // Clipboard unavailable in restricted context.
    }
  }

  const adminAccount = isAdmin(user);
  const isSuperAdmin = user.accountType === 'SUPER_ADMIN';

  return (
    <aside className="flex flex-col gap-5 border-b border-[var(--border-subtle)] bg-[var(--bg-warm-tint)] p-6 md:border-b-0 md:border-r">
      <div className="flex items-center gap-3.5 md:flex-col md:items-start md:gap-3">
        <Avatar name={user.fullName} size="lg" />
        <div className="min-w-0 space-y-1.5">
          <h1 className="break-words font-display text-[19px] font-semibold leading-snug tracking-[-0.015em] text-[var(--text-primary)]">
            {user.fullName}
          </h1>
          <Badge tone={ROLE_TONE[user.accountType]} size="sm" outline>
            {ROLE_LABEL[user.accountType]}
          </Badge>
        </div>
      </div>

      {/* Read-only login email (BR-1, AC-06) */}
      <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-4">
        <span className="block text-[12px] font-medium text-[var(--text-muted)]">
          Email đăng nhập
        </span>
        <div className="flex h-10 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-surface)] px-3">
          <Lock
            size={14}
            strokeWidth={1.65}
            className="shrink-0 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="email"
            name="email"
            aria-label="Email đăng nhập"
            aria-readonly="true"
            readOnly
            value={user.email}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--text-primary)] outline-none"
          />
          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            aria-label={emailCopied ? 'Đã sao chép email' : 'Sao chép email'}
            title={emailCopied ? 'Đã sao chép' : 'Sao chép email'}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-xs)] transition-colors hover:bg-[var(--bg-subtle)] ${
              emailCopied
                ? 'text-[var(--brand-bamboo)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {emailCopied ? <Check size={13.5} strokeWidth={2} /> : <Copy size={13.5} strokeWidth={1.75} />}
          </button>
        </div>
        <p className="text-[12px] text-[var(--text-muted)]">Email cố định, không thể thay đổi.</p>
      </div>

      {/* Read-only Admin permission groups (BR-5, AC-10) */}
      {adminAccount && (
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <span className="block text-[12px] font-medium text-[var(--text-muted)]">
            Phân quyền quản trị
          </span>
          {isSuperAdmin ? (
            <div className="space-y-1.5">
              <Badge tone="info" size="sm" outline icon={<ShieldCheck size={13} />}>
                Trưởng BQL
              </Badge>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Toàn quyền quản trị hệ thống.
              </p>
            </div>
          ) : user.adminGrants.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {user.adminGrants.map((group) => (
                <Badge key={group} tone="neutral" size="sm" outline>
                  {PERMISSION_LABEL[group]}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Chưa được phân công nhóm quyền.
            </p>
          )}
        </div>
      )}

      {/* Artisan pointer to Seller Portal shop info (BR-2, AC-07) */}
      {user.accountType === 'ARTISAN' && user.shopId && (
        <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-4">
          <span className="block text-[12px] font-medium text-[var(--text-muted)]">Gian hàng</span>
          <Link
            href="/seller/shop"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--brand-bamboo)] hover:underline"
          >
            Quản lý thông tin xưởng tại Kênh Xưởng
            <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      )}
    </aside>
  );
}

function ProfileSettingsPanel({
  user,
  fullName,
  phone,
  isDirty,
  onChangeFullName,
  onChangePhone,
  onReset,
  onSaved,
}: {
  user: CurrentUserProfile;
  fullName: string;
  phone: string;
  isDirty: boolean;
  onChangeFullName: (value: string) => void;
  onChangePhone: (value: string) => void;
  onReset: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToastStack();
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  const adminAccount = isAdmin(user);

  function validateName(value: string): string {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 100) return ERR_INVALID_INFO;
    return '';
  }

  function validatePhone(value: string): string {
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (!VN_PHONE_PATTERN.test(trimmed)) return ERR_INVALID_INFO;
    return '';
  }

  function handleCancel() {
    onReset();
    setNameError('');
    setPhoneError('');
    setFormError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const nextNameError = validateName(fullName);
    const nextPhoneError = validatePhone(phone);
    setNameError(nextNameError);
    setPhoneError(nextPhoneError);

    if (nextNameError) {
      nameRef.current?.focus();
      return;
    }
    if (nextPhoneError) {
      phoneRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      await apiFetch<CurrentUserProfile>('/me', {
        method: 'PATCH',
        body: {
          fullName: fullName.trim(),
          phone: phone.trim() || null,
        },
      });
      await onSaved();
      toast({ type: 'success', title: 'Đã lưu thông tin' });
    } catch (err) {
      const field = errorField(err);
      const message =
        err instanceof ApiError ? err.message : 'Chưa lưu được thông tin. Vui lòng thử lại.';
      if (field === 'fullName') {
        setNameError(message);
        nameRef.current?.focus();
      } else if (field === 'phone') {
        setPhoneError(message);
        phoneRef.current?.focus();
      } else {
        setFormError(message);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-1 flex-col justify-between">
      <div className="space-y-5 p-6">
        <div>
          <h2 className="text-[15.5px] font-semibold text-[var(--text-primary)]">
            Thông tin liên hệ
          </h2>
          <p className="mt-1 text-[13px] leading-[1.55] text-[var(--text-secondary)]">
            Họ tên hiển thị trên menu tài khoản. Thay đổi không làm đổi thông tin đã ghi trong đơn hàng hay yêu cầu cũ.
          </p>
        </div>

        {formError && <Alert tone="danger" title={formError} />}

        {/* items-start keeps both Input tops aligned even when one column has helper or error copy. */}
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Input
            ref={nameRef}
            label="Họ tên"
            name="fullName"
            autoComplete="name"
            maxLength={100}
            value={fullName}
            error={nameError || undefined}
            onChange={(e) => {
              const v = e.target.value;
              onChangeFullName(v);
              if (nameError) setNameError(validateName(v));
              if (formError) setFormError('');
            }}
            onBlur={() => {
              if (fullName.trim()) setNameError(validateName(fullName));
            }}
            placeholder="Nguyễn Văn Vinh"
          />

          <Input
            ref={phoneRef}
            label="Số điện thoại"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            maxLength={10}
            value={phone}
            error={phoneError || undefined}
            description={
              adminAccount
                ? 'Không bắt buộc đối với quản trị viên.'
                : 'Tùy chọn · 10 chữ số, dùng khi giao hàng.'
            }
            onChange={(e) => {
              const v = e.target.value;
              onChangePhone(v);
              if (phoneError) setPhoneError(validatePhone(v));
              if (formError) setFormError('');
            }}
            onBlur={() => {
              if (phone.trim()) setPhoneError(validatePhone(phone));
            }}
            placeholder="0912345678"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-6 py-4">
        <div className="text-[13px]">
          {isDirty && (
            <span className="font-medium text-[var(--brand-rattan)]">Có thay đổi chưa lưu</span>
          )}
        </div>
        <div className="flex w-full items-center justify-end gap-2.5 sm:w-auto">
          {isDirty && (
            <Button type="button" variant="ghost" size="md" onClick={handleCancel} disabled={saving}>
              Hủy
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!isDirty || saving}
            loading={saving}
            className="w-full sm:w-auto"
          >
            Lưu thay đổi
          </Button>
        </div>
      </div>
    </form>
  );
}

function SecuritySettingsPanel() {
  const { toast } = useToastStack();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetSeed, setResetSeed] = useState(0);

  const [currentError, setCurrentError] = useState('');
  const [newError, setNewError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const currentRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const rules = passwordRules(newPassword);
  const hasAnyInput = Boolean(currentPassword || newPassword || confirmPassword);
  const confirmMatches =
    Boolean(confirmPassword) && isValidNewPassword(newPassword) && confirmPassword === newPassword;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    const nextCurrentError = currentPassword ? '' : 'Mật khẩu hiện tại không đúng.';
    const nextNewError = isValidNewPassword(newPassword) ? '' : ERR_INVALID_NEW_PASSWORD;
    const nextConfirmError =
      !nextNewError && confirmPassword !== newPassword ? ERR_INVALID_NEW_PASSWORD : '';

    setCurrentError(nextCurrentError);
    setNewError(nextNewError);
    setConfirmError(nextConfirmError);

    if (nextCurrentError) {
      currentRef.current?.focus();
      return;
    }
    if (nextNewError) {
      newRef.current?.focus();
      return;
    }
    if (nextConfirmError) {
      confirmRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch<{ ok: true }>('/me/password', {
        method: 'POST',
        body: {
          currentPassword,
          newPassword,
          confirmPassword,
        },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setCurrentError('');
      setNewError('');
      setConfirmError('');
      setResetSeed((n) => n + 1);
      toast({ type: 'success', title: 'Đã đổi mật khẩu' });
    } catch (err) {
      const field = errorField(err);
      const message =
        err instanceof ApiError ? err.message : 'Chưa đổi được mật khẩu. Vui lòng thử lại.';
      if (field === 'currentPassword') {
        setCurrentError(message);
        currentRef.current?.focus();
      } else if (field === 'newPassword') {
        setNewError(message);
        newRef.current?.focus();
      } else if (field === 'confirmPassword') {
        setConfirmError(message);
        confirmRef.current?.focus();
      } else {
        setFormError(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-1 flex-col justify-between">
      <div className="space-y-5 p-6">
        <div>
          <h2 className="text-[15.5px] font-semibold text-[var(--text-primary)]">Đổi mật khẩu</h2>
          <p className="mt-1 text-[13px] leading-[1.55] text-[var(--text-secondary)]">
            Sau khi đổi, các phiên đăng nhập trên thiết bị khác sẽ tự động kết thúc; phiên hiện tại vẫn giữ nguyên.
          </p>
        </div>

        {formError && <Alert tone="danger" title={formError} />}

        <div key={resetSeed} className="space-y-4">
          <div className="sm:max-w-[calc(50%-0.5rem)]">
            <PasswordField
              ref={currentRef}
              label="Mật khẩu hiện tại"
              name="currentPassword"
              autoComplete="current-password"
              maxLength={64}
              value={currentPassword}
              error={currentError || undefined}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (currentError) setCurrentError('');
                if (formError) setFormError('');
              }}
            />
          </div>

          <div className="grid items-start gap-4 sm:grid-cols-2">
            <div>
              <PasswordField
                ref={newRef}
                label="Mật khẩu mới"
                name="newPassword"
                autoComplete="new-password"
                maxLength={64}
                value={newPassword}
                error={newError || undefined}
                onChange={(e) => {
                  const value = e.target.value;
                  setNewPassword(value);
                  if (newError && isValidNewPassword(value)) setNewError('');
                  if (confirmError && confirmPassword === value) setConfirmError('');
                  if (formError) setFormError('');
                }}
                onBlur={() => {
                  if (newPassword && !isValidNewPassword(newPassword)) {
                    setNewError(ERR_INVALID_NEW_PASSWORD);
                  }
                }}
              />
              {!newError && (
                <ul
                  aria-label="Yêu cầu mật khẩu mới"
                  className="mt-2 flex min-h-[20px] flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px]"
                >
                  {rules.map((rule) => (
                    <li
                      key={rule.label}
                      className={`inline-flex items-center gap-1 transition-colors ${
                        rule.met
                          ? 'font-medium text-[var(--brand-bamboo)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {rule.met ? (
                        <Check size={12.5} strokeWidth={2.4} aria-hidden="true" />
                      ) : (
                        <Circle size={11} strokeWidth={1.75} aria-hidden="true" />
                      )}
                      {rule.label}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <PasswordField
                ref={confirmRef}
                label="Nhập lại mật khẩu mới"
                name="confirmPassword"
                autoComplete="new-password"
                maxLength={64}
                value={confirmPassword}
                error={confirmError || undefined}
                onChange={(e) => {
                  const value = e.target.value;
                  setConfirmPassword(value);
                  if (confirmError && value === newPassword) setConfirmError('');
                  if (formError) setFormError('');
                }}
                onBlur={() => {
                  if (confirmPassword && confirmPassword !== newPassword) {
                    setConfirmError(ERR_INVALID_NEW_PASSWORD);
                  }
                }}
              />
              {!confirmError && (
                <p
                  aria-live="polite"
                  className={`mt-2 inline-flex min-h-[20px] items-center gap-1 text-[12px] font-medium transition-opacity duration-150 ${
                    confirmMatches ? 'text-[var(--brand-bamboo)] opacity-100' : 'opacity-0'
                  }`}
                >
                  <Check size={12.5} strokeWidth={2.4} aria-hidden="true" />
                  Mật khẩu mới trùng khớp
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-6 py-4">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--text-muted)]">
          <Lock size={13.5} strokeWidth={1.75} aria-hidden="true" />
          Mật khẩu không hiển thị lại và không được ghi nhật ký.
        </span>
        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={submitting || !hasAnyInput}
          loading={submitting}
          className="w-full sm:w-auto"
        >
          Đổi mật khẩu
        </Button>
      </div>
    </form>
  );
}
