import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';

/** Primary or secondary call-to-action link used on the /become-seller pages. */
export function CtaLink({
  href,
  label,
  variant = 'primary',
  arrow = true,
}: {
  href: string;
  label: string;
  variant?: 'primary' | 'secondary';
  arrow?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex h-11 w-fit cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-5 text-[15px] font-semibold transition-colors',
        variant === 'primary'
          ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]'
          : 'border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]',
      )}
    >
      {label}
      {arrow && <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden />}
    </Link>
  );
}
