'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import type { LeafletPinMapProps } from './leaflet-pin-map';

export type { LatLng } from './leaflet-pin-map';

/** Phú Vinh village centre, used when a shop has no saved pin yet. */
export const VILLAGE_CENTER = { lat: 20.9176, lng: 105.6908 } as const;

const LeafletPinMap = dynamic(() => import('./leaflet-pin-map'), {
  ssr: false,
  loading: () => <Skeleton className="h-[280px] w-full rounded-[var(--radius-md)]" />,
});

/**
 * Owner: Lê Chi (UC-25/26). Map with one pin: click or drag to move it, or read-only without
 * `onChange`. Used by the address change in UC-07 (UC-25 Alt-11); UC-25 adds geocoded suggestions.
 */
export function MapPinPicker({
  fallbackCenter = VILLAGE_CENTER,
  ...props
}: Omit<LeafletPinMapProps, 'fallbackCenter'> & {
  fallbackCenter?: LeafletPinMapProps['fallbackCenter'];
}) {
  return <LeafletPinMap fallbackCenter={fallbackCenter} {...props} />;
}
