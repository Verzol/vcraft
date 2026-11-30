'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';

/**
 * Right-hand panel shared by the cart and the wishlist, so both open, look and close the same way:
 * dimmed page, 420px panel sliding in, title + count, scrolling body, fixed footer. Escape or a click
 * on the page closes it.
 */
export function SideDrawer({
  open,
  onClose,
  title,
  count,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  count?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const { dismiss } = useToastStack();

  // Toasts from before the drawer opened are about something else: clear them. `data-drawer-open`
  // moves new toasts off the panel (globals.css).
  useEffect(() => {
    if (!open) return;
    dismiss();
    document.documentElement.setAttribute('data-drawer-open', '');
    return () => document.documentElement.removeAttribute('data-drawer-open');
  }, [open, dismiss]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[color-mix(in_oklab,var(--ink-primary)_35%,transparent)] backdrop-blur-[2px]"
          />
          <motion.aside
            initial={reduced ? { opacity: 0 } : { x: '100%' }}
            animate={reduced ? { opacity: 1 } : { x: 0 }}
            exit={reduced ? { opacity: 0 } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="relative z-10 flex h-full w-full max-w-[420px] flex-col bg-[var(--bg-surface)] shadow-[var(--shadow-md)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <h2 className="font-display text-[17px] font-semibold">
                {title} {count && <span className="font-normal text-[var(--text-muted)]">({count})</span>}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Đóng ${title.toLowerCase()}`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5">{children}</div>
            {footer && <div className="border-t border-[var(--border-subtle)] px-5 pb-5 pt-4">{footer}</div>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Empty state used inside a SideDrawer. */
export function DrawerEmpty({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center text-center">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--brand-rattan)]">{icon}</span>
      <h3 className="mt-4 font-display text-[16px] font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-[260px] text-[14px] text-[var(--text-secondary)]">{body}</p>
      <div className="mt-5">{action}</div>
    </div>
  );
}
