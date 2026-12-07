import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { homeStyles, tx } from '@/components/storefront/home/typography';
import { cn } from '@/lib/cn';

/** Call-to-action link on the /become-seller pages, same buttons as the home page. */
export function CtaLink({
  href,
  label,
  variant = 'primary',
  arrow = true,
  ...rest
}: {
  href: string;
  label: string;
  variant?: 'primary' | 'secondary';
  arrow?: boolean;
} & Omit<ComponentProps<typeof Link>, 'href' | 'children' | 'className'>) {
  // `rest` carries ref and onClick so the link can sit inside a Radix `asChild` slot (DialogClose).
  return (
    <Link
      {...rest}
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
