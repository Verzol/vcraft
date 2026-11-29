import { forwardRef } from 'react';
import { cn } from '@/lib/cn';

/** Soft circular 40px header action (search, wishlist, bell, cart). */
export const iconButtonClass =
  'relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)] transition-all duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--brand-bamboo)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-bamboo)]/40';

export const IconButton = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement>>(
  function IconButton({ className, type = 'button', ...props }, ref) {
    return <button ref={ref} type={type} className={cn(iconButtonClass, className)} {...props} />;
  },
);

/** Small count bubble for an icon button (unread notifications, cart lines, wishlist). */
export function CountBubble({
  count,
  tone = 'bamboo',
}: {
  count: number;
  tone?: 'bamboo' | 'terracotta' | 'rattan';
}) {
  if (count <= 0) return null;
  const toneClass =
    tone === 'terracotta'
      ? 'bg-[var(--accent-terracotta)]'
      : tone === 'rattan'
        ? 'bg-[var(--brand-rattan)]'
        : 'bg-[var(--brand-bamboo)]';
  return (
    <span
      className={cn(
        'absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full px-1 text-center text-[11px] font-semibold leading-[18px] text-white shadow-xs',
        toneClass,
      )}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
