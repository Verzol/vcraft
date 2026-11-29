import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { homeStyles, tx } from './typography';

export function SectionHeader({
  id,
  eyebrow,
  title,
  lead,
  action,
  tone = 'canvas',
  className,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  action?: { href: string; label: string };
  tone?: 'canvas' | 'band';
  className?: string;
}) {
  const isBand = tone === 'band';

  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-6', className)}>
      <div className="max-w-[680px]">
        <p
          className={cn(
            tx('body-4'),
            'inline-flex items-center gap-2 uppercase tracking-[0.12em]',
            isBand ? 'text-[var(--band-muted)]' : 'text-[var(--brand-rattan)]',
          )}
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-jade)]"
          />
          {eyebrow}
        </p>
        <h2
          id={id}
          className={cn(
            tx('heading-3'),
            'mt-3',
            isBand ? 'text-[var(--band-fg)]' : 'text-[var(--text-primary)]',
          )}
        >
          {title}
        </h2>
        {lead && (
          <p
            className={cn(
              tx('body-3'),
              'mt-4',
              isBand ? 'text-[var(--band-muted)]' : 'text-[var(--text-secondary)]',
            )}
          >
            {lead}
          </p>
        )}
      </div>

      {action && (
        <Link
          href={action.href}
          className={cn(
            homeStyles['text-link'],
            tx('button-md'),
            'group',
            isBand && 'text-[var(--band-accent)] hover:text-[var(--band-fg)]',
          )}
        >
          {action.label}
          <ArrowRight
            className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </Link>
      )}
    </div>
  );
}
