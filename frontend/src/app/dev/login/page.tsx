'use client';

import { notFound, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { notifyAuthChanged, useAuth } from '@/components/providers/auth-provider';
import { apiFetch, ApiError } from '@/lib/api-client';
import { defaultHomeFor } from '@/lib/auth-redirect';

interface DevAccount {
  email: string;
  fullName: string;
  accountType: string;
  shop: { name: string; status: string } | null;
}

/**
 * DEVELOPMENT ONLY: one-click sign-in as any seeded account, no password (real login: /login, UC-04).
 * Needs DEV_LOGIN_ENABLED=true in backend/.env. In production builds this page is a 404.
 */
export default function DevLoginPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <DevLogin />;
}

function DevLogin() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [accounts, setAccounts] = useState<DevAccount[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ items: DevAccount[] }>('/dev/accounts')
      .then((res) => setAccounts(res.items))
      .catch((err: unknown) =>
        setError(
          err instanceof ApiError && err.status === 404
            ? 'Dev login is off. Set DEV_LOGIN_ENABLED=true in backend/.env and restart the API.'
            : 'Cannot reach the API. Is `npm run dev` running and Docker up?',
        ),
      );
  }, []);

  async function signIn(account: DevAccount) {
    await apiFetch('/dev/login', { method: 'POST', body: { email: account.email } });
    notifyAuthChanged();
    const profile = await refresh();
    const target = profile
      ? profile.accountType === 'ARTISAN' && profile.shopId
        ? '/seller'
        : defaultHomeFor(profile)
      : '/';
    if (target.startsWith('http')) {
      window.location.assign(target);
    } else {
      router.push(target);
    }
  }

  return (
    <main className="mx-auto max-w-[720px] px-6 py-12">
      <h1 className="text-2xl font-semibold">Dev login</h1>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">
        Local only. Signed in as: <strong>{user ? `${user.email} (${user.accountType})` : 'nobody'}</strong>
      </p>
      {error && <p className="mt-6 rounded-md border border-red-300 bg-red-50 p-3 text-sm">{error}</p>}
      <ul className="mt-6 divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
        {accounts.map((account) => (
          <li key={account.email} className="flex items-center justify-between gap-4 p-3">
            <div>
              <p className="font-medium">{account.fullName}</p>
              <p className="text-sm text-[var(--text-secondary)]">
                {account.email} · {account.accountType}
                {account.shop ? ` · ${account.shop.name} (${account.shop.status})` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signIn(account)}
              className="rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-3 py-1.5 text-sm text-[var(--cta-fg)]"
            >
              Sign in
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
