'use client';

import { RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/arc/button/button';

export function RetryTrace() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="mx-auto flex max-w-[720px] flex-wrap items-center justify-center gap-4 px-4 py-12">
      <p role="alert" className="text-sm text-[var(--status-danger-fg)]">
        Trang chưa tải xong. Vui lòng thử lại.
      </p>
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        <RotateCcw size={16} aria-hidden="true" />
        {pending ? 'Đang tải…' : 'Thử lại'}
      </Button>
    </div>
  );
}
