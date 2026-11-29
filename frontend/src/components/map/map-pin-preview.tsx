'use client';

/**
 * SLOT — owner: Lê Chi (UC-25/26). Read-only map preview of a pin, reused by the moderation
 * screen for address changes (UC-02, Giang Tuấn Minh) and the shop page.
 */
export interface MapPinPreviewProps {
  latitude: number | null;
  longitude: number | null;
  label?: string;
}

export function MapPinPreview(_props: MapPinPreviewProps) {
  return null;
}
