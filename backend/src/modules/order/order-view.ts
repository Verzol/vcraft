import { Prisma } from '@prisma/client';

/** Ready-order states (orders.state for kind READY), BRD 08 Terms. */
export const ReadyState = {
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  PENDING_CONFIRM: 'PENDING_CONFIRM',
  CANCELLED: 'CANCELLED',
} as const;

export const PAYMENT_WINDOW_MS = 15 * 60 * 1000;
export const CONFIRM_WINDOW_MS = 72 * 60 * 60 * 1000;

export const DELIVERY_LABEL: Record<string, string> = {
  PICKUP: 'Nhận tại xưởng',
  SHOP_DELIVERY: 'Xưởng tự giao',
  GHN: 'Giao qua GHN',
};

export interface RecipientSnapshot {
  fullName: string;
  phone: string;
  provinceCode?: string;
  provinceName?: string;
  wardCode?: string;
  wardName?: string;
  addressDetail?: string;
}

export interface DeliverySnapshot {
  method: string;
  fee: number;
  /** Workshop address shown for "Nhận tại xưởng" (step 4). */
  shopAddress: string;
}

export interface ProductSnapshot {
  name: string;
  slug: string;
  image: string | null;
}

export const orderInclude = {
  lines: true,
  shop: { select: { id: true, name: true, slug: true, address: true, ownerId: true } },
  paymentAttempts: { orderBy: { createdAt: 'desc' }, take: 1 },
  events: { where: { toState: ReadyState.CANCELLED }, orderBy: { occurredAt: 'desc' }, take: 1 },
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** Minutes left to pay a PENDING_PAYMENT order (rounded up), else null. */
export function minutesLeft(order: { state: string; paymentDueAt: Date | null }, now = new Date()) {
  if (order.state !== ReadyState.PENDING_PAYMENT || !order.paymentDueAt) return null;
  return Math.max(0, Math.ceil((order.paymentDueAt.getTime() - now.getTime()) / 60000));
}

/** Buyer view of a ready order: everything was snapshotted at checkout (UC-31 BR-4). */
export function toOrderView(order: OrderWithDetails) {
  const delivery = order.deliverySnapshot as unknown as DeliverySnapshot;
  const attempt = order.paymentAttempts[0];
  return {
    id: order.id,
    code: order.code,
    state: order.state,
    paymentState: order.paymentState,
    paymentMethod: order.paymentMethod,
    deliveryMethod: order.deliveryMethod,
    subtotal: Number(order.amount) - delivery.fee,
    shippingFee: delivery.fee,
    amount: Number(order.amount),
    note: order.note,
    recipient: order.recipientSnapshot as unknown as RecipientSnapshot,
    shop: {
      id: order.shop.id,
      name: order.shop.name,
      slug: order.shop.slug,
      address: delivery.shopAddress,
    },
    lines: order.lines.map((l) => {
      const p = l.productSnapshot as unknown as ProductSnapshot;
      return {
        productId: l.productId,
        name: p.name,
        slug: p.slug,
        image: p.image,
        unitPrice: Number(l.unitPrice),
        quantity: l.quantity,
        lineTotal: Number(l.unitPrice) * l.quantity,
      };
    }),
    createdAt: order.createdAt,
    paymentDueAt: order.paymentDueAt,
    confirmDueAt: order.confirmDueAt,
    payment: attempt ? { status: attempt.status, createdAt: attempt.createdAt } : null,
    minutesLeft: minutesLeft(order),
    cancelReason: order.events[0]?.reason ?? null,
  };
}

export type OrderView = ReturnType<typeof toOrderView>;
