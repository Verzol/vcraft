'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

const SAFETY_TIMEOUT_MS = 8000;

/**
 * Layer 1 of the 3-layer transition stack (docs/design/design-system.md):
 * Thin 2px woven-bamboo progress bar at the top of the viewport triggered immediately on internal link clicks.
 */
export function RouteProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [phase, setPhase] = useState<'idle' | 'loading' | 'finishing'>('idle');
  const timeoutRef = useRef<number | null>(null);
  const finishRef = useRef<number | null>(null);

  const routeKey = `${pathname}?${searchParams.toString()}`;
  const prevRouteRef = useRef(routeKey);

  useEffect(() => {
    if (prevRouteRef.current === routeKey) return;
    prevRouteRef.current = routeKey;

    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    setPhase((current) => {
      if (current === 'idle') return 'idle';
      if (finishRef.current) window.clearTimeout(finishRef.current);
      finishRef.current = window.setTimeout(() => setPhase('idle'), 240);
      return 'finishing';
    });
  }, [routeKey]);

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!target || target.getAttribute('target') === '_blank' || target.hasAttribute('download')) {
        return;
      }
      const rawHref = target.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }
      let nextUrl: URL;
      try {
        nextUrl = new URL(rawHref, window.location.href);
      } catch {
        return;
      }
      if (nextUrl.origin !== window.location.origin) return;
      if (nextUrl.pathname === window.location.pathname && nextUrl.search === window.location.search) {
        return;
      }

      if (finishRef.current) window.clearTimeout(finishRef.current);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      setPhase('loading');
      timeoutRef.current = window.setTimeout(() => setPhase('idle'), SAFETY_TIMEOUT_MS);
    };

    document.addEventListener('click', onDocumentClick, true);
    return () => {
      document.removeEventListener('click', onDocumentClick, true);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      if (finishRef.current) window.clearTimeout(finishRef.current);
    };
  }, []);

  if (phase === 'idle') return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2.5px] overflow-hidden"
    >
      <div
        className={`h-full bg-[image:var(--nan-weave)] transition-[width,opacity] ease-[var(--ease-calm)] motion-reduce:transition-none ${
          phase === 'loading'
            ? 'w-[78%] opacity-100 duration-[1400ms]'
            : 'w-full opacity-0 duration-200'
        }`}
      />
    </div>
  );
}
