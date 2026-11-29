import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Section heading for the home page: small eyebrow, one large title, optional lead and a text link.
 * One idea per section, no pills or badges around the title (keeps the page from looking templated).
 */
export function SectionHead({
  id,
  eyebrow,
  title,
  lead,
  link,
  tone = 'light',
  className,
}: {
  id?: string;
  eyebrow: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  link?: { href: string; label: string };
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const dark = tone === 'dark';
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-x-10 gap-y-4', className)}>
      <div className="max-w-[760px]">
        <p className={cn('text-[12.5px] font-semibold uppercase tracking-[0.16em]', dark ? 'text-[var(--band-muted)]' : 'text-[var(--brand-rattan)]')}>
          {eyebrow}
        </p>
        <h2
          id={id}
          className={cn(
            'mt-3 font-display text-[clamp(32px,4.2vw,52px)] font-bold leading-[1.05] tracking-[-0.025em]',
            dark ? 'text-[var(--band-fg)]' : 'text-[var(--text-primary)]',
          )}
        >
          {title}
        </h2>
        {lead && (
          <p className={cn('mt-4 max-w-[620px] text-[16.5px] leading-relaxed', dark ? 'text-[var(--band-muted)]' : 'text-[var(--text-secondary)]')}>
            {lead}
          </p>
        )}
      </div>
      {link && (
        <Link
          href={link.href}
          className={cn(
            'group inline-flex items-center gap-1.5 border-b pb-0.5 text-[15px] font-medium',
            dark ? 'border-[var(--band-rule)] text-[var(--band-fg)]' : 'border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--brand-bamboo)] hover:text-[var(--brand-bamboo)]',
          )}
        >
          {link.label}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
        </Link>
      )}
    </div>
  );
}

