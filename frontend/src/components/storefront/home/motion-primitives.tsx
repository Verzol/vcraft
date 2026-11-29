'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

/** B7 base motion curve: weighted deceleration, never linear or browser default ease. */
export const BASE_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * B7 scroll reveal wrapper: rises 32px (Spacing-400) and fades 0 -> 1 over 700ms once on entry
 * via IntersectionObserver (motion/react whileInView). Under prefers-reduced-motion, uses a plain
 * opacity fade with zero travel.
 */
export function ScrollReveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 32 }}
      whileInView={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{
        duration: reduced ? 0.25 : 0.7,
        delay: reduced ? 0 : delay,
        ease: BASE_EASE,
      }}
    >
      {children}
    </motion.div>
  );
}
