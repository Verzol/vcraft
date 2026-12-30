'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface LeafletPinMapProps {
  value: LatLng | null;
  /** Omit for a read-only map. */
  onChange?: (value: LatLng) => void;
  /** Where the map opens when there is no pin yet. */
  fallbackCenter: LatLng;
  label: string;
}

/** Drawn with tokens instead of Leaflet's PNG marker, which bundlers do not resolve. */
const pinIcon = L.divIcon({
  className: '',
  html: '<span style="display:block;width:22px;height:22px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--brand-rattan,#b5651d);border:3px solid var(--bg-surface,#fff);box-shadow:0 2px 6px rgb(0 0 0 / .35)"></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 26],
});

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

function ClickToPlace({ onChange }: { onChange?: (value: LatLng) => void }) {
  useMapEvents({
    click(e) {
      onChange?.({ lat: round6(e.latlng.lat), lng: round6(e.latlng.lng) });
    },
  });
  return null;
}

/** Keeps the view on the pin when it is moved from outside (e.g. reset to the saved pin). */
function FollowPin({ value }: { value: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (value && !map.getBounds().contains([value.lat, value.lng])) {
      map.panTo([value.lat, value.lng]);
    }
  }, [map, value]);
  return null;
}

/** OpenStreetMap + Leaflet (architecture.md §5 decision 4). Load through MapPinPicker (no SSR). */
export default function LeafletPinMap({
  value,
  onChange,
  fallbackCenter,
  label,
}: LeafletPinMapProps) {
  const center = value ?? fallbackCenter;
  const handlers = useMemo(
    () => ({
      dragend(e: L.LeafletEvent) {
        const p = (e.target as L.Marker).getLatLng();
        onChange?.({ lat: round6(p.lat), lng: round6(p.lng) });
      },
    }),
    [onChange],
  );

  return (
    <div
      role="application"
      aria-label={label}
      className="isolate h-[280px] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)]"
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={16}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickToPlace onChange={onChange} />
        <FollowPin value={value} />
        {value && (
          <Marker
            position={[value.lat, value.lng]}
            icon={pinIcon}
            draggable={!!onChange}
            eventHandlers={handlers}
          />
        )}
      </MapContainer>
    </div>
  );
}
