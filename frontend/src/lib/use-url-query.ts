'use client';

import { usePathname, useSearchParams } from 'next/navigation';

type Patch = Record<string, string | null>;

/**
 * Keeps list filters and the page number in the URL, so Back and shared links restore them. Uses the
 * native History API, which Next.js syncs with `useSearchParams` without asking the server for the page.
 */
export function useUrlQuery() {
  const params = useSearchParams();
  const pathname = usePathname();

  /** `null` or an empty value removes the key. `replace` adds no Back step (typing in a search box). */
  const setQuery = (patch: Patch, { replace = false } = {}) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    const url = query ? `${pathname}?${query}` : pathname;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
  };

  return { params, setQuery };
}
