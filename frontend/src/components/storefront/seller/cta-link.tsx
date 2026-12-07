import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { homeStyles, tx } from '@/components/storefront/home/typography';
import { cn } from '@/lib/cn';

/** Call-to-action link on the /become-seller pages, same buttons as the home page. */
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
        homeStyles[variant === 'primary' ? 'btn-primary' : 'btn-secondary'],
        tx('button-md'),
        'group w-fit cursor-pointer px-5 py-3',
      )}
    >
      {label}
      {arrow && (
        <ArrowRight
          className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
          strokeWidth={2}
          aria-hidden
        />
      )}
    </Link>
  );
}
