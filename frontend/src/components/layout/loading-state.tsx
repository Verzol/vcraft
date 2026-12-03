'use client';

import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

export type LoadingStateSize = 'screen' | 'section' | 'inline';

/**
 * Unified loading indicator shared across route guards (`area-gate.tsx`), App Router `loading.tsx`,
 * and initial page/panel fetches. Keeps every wait state consistent across Buyer, Seller and Admin.
 */
export function LoadingState({
  label = 'Đang tải...',
  size = 'section',
  delayMs = 0,
  className,
}: {
  label?: string;
  /** `screen`: full viewport (portal gates), `section`: page content area, `inline`: inside a card/table. */
  size?: LoadingStateSize;
  /** Optional delay before painting to avoid brief flashes on instant transitions. */
  delayMs?: number;
  className?: string;
}) {
  const [delayElapsed, setDelayElapsed] = useState(false);

  useEffect(() => {
    if (delayMs <= 0) return;
    const timer = window.setTimeout(() => setDelayElapsed(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  const visible = delayMs <= 0 || delayElapsed;

  const wrapperClass =
    size === 'screen'
      ? 'flex min-h-screen w-full items-center justify-center bg-[var(--bg-canvas)] px-4'
      : size === 'section'
        ? 'flex min-h-[340px] w-full items-center justify-center px-4 py-12'
        : 'flex w-full items-center justify-center px-4 py-10';

  const iconSize = size === 'inline' ? 18 : 22;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(wrapperClass, className)}
    >
      {visible && (
        <div className="inline-flex flex-col items-center gap-2.5 text-center">
          <Loader2
            size={iconSize}
            strokeWidth={1.85}
            aria-hidden="true"
            className="animate-spin text-[var(--brand-bamboo)]"
          />
          <span className="text-[13.5px] font-medium text-[var(--text-secondary)]">{label}</span>
        </div>
      )}
    </div>
  );
}
