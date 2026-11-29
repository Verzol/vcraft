import { cn } from '@/lib/cn';

/** Placeholder photos are marked so nobody mistakes them for real shots from the village. */
export const PHOTO_NOTE = 'Ảnh minh họa';

/** The four placeholder photos used on the home page until the team shoots in Phú Vinh. */
export const PHOTOS = {
  hands: { src: '/images/home/hero-weaving.webp', alt: 'Đôi tay người thợ đan thân giỏ mây tại xưởng' },
  lamp: { src: '/images/home/product-lamp.webp', alt: 'Đèn thả mây đan mắt cáo treo trên bàn gỗ' },
  tray: { src: '/images/home/product-tray.webp', alt: 'Khay tre với hai chén trà trên mặt bàn đá' },
  basket: { src: '/images/home/product-basket.webp', alt: 'Giỏ mây đan lỗ tròn đặt trên khăn vải' },
} as const;

/** The "Ảnh minh họa" chip that sits on every placeholder photo. Resets type so a parent heading can't squash it. */
export function PhotoNote({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'pointer-events-none rounded-full bg-[color-mix(in_oklab,var(--bg-canvas)_88%,transparent)] px-2.5 py-0.5 font-sans text-xs font-medium normal-case leading-normal tracking-normal text-[var(--text-secondary)]',
        className,
      )}
    >
      {PHOTO_NOTE}
    </span>
  );
}
