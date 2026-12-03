'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * Layer 2 of the route transition stack: a 160ms 4px rise inside `<main>` (CSS `.page-enter` in globals.css).
 * No opacity fade, so the new page is readable from the first frame; header and sidebar stay anchored.
 */
export function PageEnter({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="page-enter">
      {children}
    </div>
  );
}
