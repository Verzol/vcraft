import { Prisma, ProductVisibility, ShopStatus } from '@prisma/client';

/** Ready-order states (orders.state for kind READY), data-dictionary `ReadyOrderState`. */
export const ReadyState = {
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  PENDING_CONFIRM: 'PENDING_CONFIRM',
  PREPARING: 'PREPARING',
  SHIPPING: 'SHIPPING',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;
export type ReadyStateValue = (typeof ReadyState)[keyof typeof ReadyState];
export const READY_STATES = Object.values(ReadyState);

/** Vietnamese state names for messages such as ERR-UC32-03. */
export const READY_STATE_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PENDING_CONFIRM: 'Chờ xác nhận',
  PREPARING: 'Đang chuẩn bị',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã hủy',
};

export const PAYMENT_WINDOW_MS = 15 * 60 * 1000;
export const CONFIRM_WINDOW_MS = 72 * 60 * 60 * 1000;
/** UC-32 BR-7: a delivered order completes by itself after 7 days. */
export const AUTO_COMPLETE_MS = 7 * 24 * 60 * 60 * 1000;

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
  lines: {
    orderBy: { id: 'asc' },
    include: {
      product: { select: { visibility: true, shop: { select: { status: true } } } },
    },
  },
  shop: { select: { id: true, name: true, slug: true, address: true, ownerId: true } },
  paymentAttempts: {
    orderBy: { createdAt: 'desc' },
    include: { refunds: { orderBy: { createdAt: 'desc' }, take: 1 } },
  },
  events: { orderBy: { occurredAt: 'desc' } },
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** Minutes left to pay a PENDING_PAYMENT order (rounded up), else null. */
export function minutesLeft(order: { state: string; paymentDueAt: Date | null }, now = new Date()) {
  if (order.state !== ReadyState.PENDING_PAYMENT || !order.paymentDueAt) return null;
  return Math.max(0, Math.ceil((order.paymentDueAt.getTime() - now.getTime()) / 60000));
}

/** Who did a history step (UC-32 Data Fields): the buyer, the workshop, or the system. */
export type OrderActor = 'BUYER' | 'SHOP' | 'SYSTEM';

/** Buttons the viewer may use (UC-32 Alt-05 step 2); the backend checks again on every action. */
export type OrderAction =
  'CONFIRM' | 'REJECT' | 'START_DELIVERY' | 'MARK_DELIVERED' | 'CONFIRM_RECEIVED';

/** UC-32 BR-1, BR-2, BR-5: what each side may do from each state. */
export function allowedActions(
  order: { state: string; deliveryMethod: string },
  role: 'buyer' | 'seller',
): OrderAction[] {
  if (role === 'buyer') return order.state === ReadyState.DELIVERED ? ['CONFIRM_RECEIVED'] : [];
  switch (order.state) {
    case ReadyState.PENDING_CONFIRM:
      return ['CONFIRM', 'REJECT'];
    case ReadyState.PREPARING:
      return order.deliveryMethod === 'PICKUP' ? ['MARK_DELIVERED'] : ['START_DELIVERY'];
    case ReadyState.SHIPPING:
      return ['MARK_DELIVERED'];
    default:
      return [];
  }
}

/**
 * UC-33 BR-1: the buyer cancels while the order waits for payment or for the workshop; only the
 * workshop cancels while it prepares; nobody cancels from SHIPPING on.
 */
export function canCancel(order: { state: string }, role: 'buyer' | 'seller'): boolean {
  if (role === 'buyer') {
    return order.state === ReadyState.PENDING_PAYMENT || order.state === ReadyState.PENDING_CONFIRM;
  }
  return order.state === ReadyState.PREPARING;
}

/** A product link only while the product is still public (UC-32 BR-13, AC-26). */
function isPublic(product: OrderWithDetails['lines'][number]['product']) {
  return (
    !!product &&
    product.visibility === ProductVisibility.PUBLISHED &&
    product.shop.status !== ShopStatus.PREPARING
  );
}

/**
 * View of a ready order for its buyer or its workshop (UC-31 result page, UC-32 detail). Everything
 * comes from the snapshot taken at checkout (UC-31 BR-4); recipient data goes only to these two sides.
 */
export function toOrderView(order: OrderWithDetails, role: 'buyer' | 'seller' = 'buyer') {
  const delivery = order.deliverySnapshot as unknown as DeliverySnapshot;
  const attempt = order.paymentAttempts[0];
  const refund = order.paymentAttempts.flatMap((a) => a.refunds)[0];
  const closing = order.events.find(
    (e) => e.toState === ReadyState.CANCELLED || e.toState === ReadyState.REJECTED,
  );
  const closed = order.state === ReadyState.CANCELLED || order.state === ReadyState.REJECTED;
  const actorOf = (actorId: string | null): OrderActor =>
    actorId === null ? 'SYSTEM' : actorId === order.buyerId ? 'BUYER' : 'SHOP';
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
        id: l.id,
        productId: l.productId,
        name: p.name,
        slug: isPublic(l.product) ? p.slug : null,
        image: p.image,
        unitPrice: Number(l.unitPrice),
        quantity: l.quantity,
        lineTotal: Number(l.unitPrice) * l.quantity,
        // UC-33 BR-3: what the workshop kept off sale when it cancelled; 0 for every other order.
        damagedQty: closed ? l.quantity - l.restockedQty : 0,
      };
    }),
    createdAt: order.createdAt,
    paymentDueAt: order.paymentDueAt,
    confirmDueAt: order.state === ReadyState.PENDING_CONFIRM ? order.confirmDueAt : null,
    deliveredAt: order.deliveredAt,
    autoCompleteAt:
      order.state === ReadyState.DELIVERED && order.deliveredAt
        ? new Date(order.deliveredAt.getTime() + AUTO_COMPLETE_MS)
        : null,
    payment: attempt ? { status: attempt.status, createdAt: attempt.createdAt } : null,
    refund: refund ? { state: refund.state, amount: Number(refund.amount) } : null,
    minutesLeft: minutesLeft(order),
    cancelReason: closing?.reason ?? null,
    history: order.events.map((e) => ({
      action: e.action,
      fromState: e.fromState,
      toState: e.toState,
      actor: actorOf(e.actorId),
      reason: e.reason,
      occurredAt: e.occurredAt,
    })),
    role,
    allowedActions: allowedActions(order, role),
    canCancel: canCancel(order, role),
  };
}

export type OrderView = ReturnType<typeof toOrderView>;
