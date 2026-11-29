'use client';

/**
 * SLOT — owner: Giang Tuấn Minh (UC-33). Placed on ready-order detail (Minh) and custom-order
 * detail pages (Hưng Phan, UC-21/22): cancel button/modal, cancel requests, refund banners.
 */
export interface OrderCancelSlotProps {
  orderId: string;
  kind: 'READY' | 'CUSTOM';
  viewer: 'BUYER' | 'SELLER';
}

export function OrderCancelSlot(_props: OrderCancelSlotProps) {
  return null;
}
