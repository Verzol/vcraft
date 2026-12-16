import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { NotificationArea, PaymentMethod, PaymentState, Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import {
  OutboxRecipient,
  OutboxService,
  OutboxTemplate,
} from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ListOrdersQuery, OrderTransitionDto } from './dto/order.dto';
import { restockOrder } from './order-stock';
import {
  allowedActions,
  AUTO_COMPLETE_MS,
  OrderAction,
  orderInclude,
  OrderView,
  ProductSnapshot,
  READY_STATE_LABEL,
  RecipientSnapshot,
  ReadyState,
  ReadyStateValue,
  toOrderView,
} from './order-view';
import { RefundService } from './refund.service';

export const OrderError = {
  STATE_CHANGED: 'ERR-UC32-01',
  INVALID_REASON: 'ERR-UC32-02',
  INVALID_TRANSITION: 'ERR-UC32-03',
  CASH_NOT_CONFIRMED: 'ERR-UC32-04',
  NOT_FOUND: 'ERR-UC32-05',
} as const;

export const ORDER_PAGE_SIZE = 20;
export const CONFIRM_EXPIRED_REASON = 'Xưởng không xác nhận trong 3 ngày';

/** Where each action takes the order (UC-32 BR-1); MARK_DELIVERED comes from two states (BR-5). */
const TARGET: Record<OrderAction, ReadyStateValue> = {
  CONFIRM: ReadyState.PREPARING,
  REJECT: ReadyState.REJECTED,
  START_DELIVERY: ReadyState.SHIPPING,
  MARK_DELIVERED: ReadyState.DELIVERED,
  CONFIRM_RECEIVED: ReadyState.COMPLETED,
};

const vnd = (amount: bigint | number) => `${Number(amount).toLocaleString('vi-VN')} ₫`;

type Role = 'buyer' | 'seller';

/**
 * UC-32: lists, detail and state changes of ready orders for their buyer and their workshop, plus the
 * 3-day confirm and 7-day complete jobs. Every action checks ownership and state on the locked row
 * (BR-2, BR-10); notifications carry the order code only, never recipient data (BR-9).
 */
@Injectable()
export class OrderManagementService {
  private readonly logger = new Logger(OrderManagementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly refunds: RefundService,
  ) {}

  /** `GET /orders`: newest first, 20 per page (BR-14). */
  async list(user: AuthenticatedUser, query: ListOrdersQuery) {
    const scope = this.scope(user, query.role);
    const q = query.q?.trim();
    const matched = q ? await this.search(scope, query.role, q) : null;
    const orders = await this.prisma.order.findMany({
      where: {
        kind: 'READY',
        ...scope,
        ...(query.state ? { state: query.state } : {}),
        ...(matched ? { id: { in: matched } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: ORDER_PAGE_SIZE + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: {
        shop: { select: { id: true, name: true, slug: true } },
        _count: { select: { lines: true } },
        lines: { take: 1, orderBy: { id: 'asc' }, select: { productSnapshot: true } },
        events: { take: 1, orderBy: { occurredAt: 'desc' }, select: { occurredAt: true } },
      },
    });
    const page = orders.slice(0, ORDER_PAGE_SIZE);
    const seller = query.role === 'seller';
    return {
      items: page.map((o) => ({
        id: o.id,
        code: o.code,
        createdAt: o.createdAt,
        itemCount: o._count.lines,
        amount: Number(o.amount),
        deliveryMethod: o.deliveryMethod,
        paymentMethod: o.paymentMethod,
        state: o.state,
        paymentState: o.paymentState,
        confirmDueAt: o.state === ReadyState.PENDING_CONFIRM ? o.confirmDueAt : null,
        shop: o.shop,
        firstItem: firstItem(o.lines[0]?.productSnapshot),
        otherItemCount: Math.max(0, o._count.lines - 1),
        updatedAt: o.events[0]?.occurredAt ?? o.createdAt,
        // Only the workshop needs these to work the order; the buyer already knows them (BR-10).
        ...(seller ? sellerFields(o) : {}),
      })),
      nextCursor: orders.length > ORDER_PAGE_SIZE ? page[page.length - 1].id : null,
    };
  }

  /** `GET /orders/{id}` for the buyer or the workshop of the order (BR-10). */
  async detail(user: AuthenticatedUser, orderId: string): Promise<OrderView> {
    const { order, role } = await this.visible(user, orderId);
    return toOrderView(order, role);
  }

  /** `POST /orders/{id}/transitions` (Main Flow step 4-8, Alt-01, Alt-02). */
  async transition(
    user: AuthenticatedUser,
    orderId: string,
    dto: OrderTransitionDto,
  ): Promise<OrderView> {
    const { role } = await this.visible(user, orderId);
    // BR-2: a buyer only confirms receipt; the workshop does everything else (AC-28).
    const buyerAction = dto.action === 'CONFIRM_RECEIVED';
    if ((role === 'buyer') !== buyerAction) throw notFound();

    const reason = dto.action === 'REJECT' ? validReason(dto.reason) : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { shop: { select: { ownerId: true } } },
      });
      // Alt-07: the page showed an older state (cancelled meanwhile, another device acted).
      if (dto.fromState && dto.fromState !== order.state) {
        throw new BusinessException(
          OrderError.STATE_CHANGED,
          'Đơn hàng vừa được cập nhật. Vui lòng xem lại trạng thái mới.',
          HttpStatus.CONFLICT,
          { state: order.state },
        );
      }
      const to = TARGET[dto.action];
      if (!allowedActions(order, role).includes(dto.action)) {
        throw new BusinessException(
          OrderError.INVALID_TRANSITION,
          `Không thể chuyển đơn từ ${READY_STATE_LABEL[order.state] ?? order.state} sang ${READY_STATE_LABEL[to]}.`,
          HttpStatus.CONFLICT,
          { from: order.state, to },
        );
      }
      const cod = order.paymentMethod === PaymentMethod.COD;
      if (dto.action === 'MARK_DELIVERED' && cod && dto.cashCollected !== true) {
        throw new BusinessException(
          OrderError.CASH_NOT_CONFIRMED,
          `Vui lòng xác nhận đã thu đủ ${vnd(order.amount)} trước khi đánh dấu đã giao.`,
          HttpStatus.UNPROCESSABLE_ENTITY,
          { amount: Number(order.amount) },
        );
      }

      const now = new Date();
      await tx.order.update({
        where: { id: orderId },
        data: {
          state: to,
          ...(dto.action === 'MARK_DELIVERED'
            ? {
                deliveredAt: now,
                // BR-6: COD is paid only when the workshop confirms it collected the money.
                ...(cod ? { paymentState: PaymentState.PAID, balanceCollectedAt: now } : {}),
              }
            : {}),
        },
      });
      if (dto.action === 'REJECT') {
        await restockOrder(tx, orderId);
        // BR-3: an online payment goes back (UC-33 Alt-08); the order is REJECTED right away (AC-29).
        if (order.paymentState === PaymentState.PAID) {
          await this.refunds.queue(tx, orderId, 'SHOP_REJECTED');
        }
      }
      await tx.orderEvent.create({
        data: {
          orderId,
          actorId: user.id,
          action: dto.action,
          fromState: order.state,
          toState: to,
          reason,
        },
      });
      await this.outbox.emit(tx, {
        kind: `READY_ORDER_${dto.action}`,
        subjectType: 'READY_ORDER',
        subjectId: orderId,
        operationKey: `order:${orderId}:${dto.action}`,
        actorId: user.id,
        beforeState: order.state,
        afterState: to,
        recipients: [noticeFor(dto.action, order, reason)],
      });
    });
    return this.detail(user, orderId);
  }

  /** Alt-03 (every 15 min): PENDING_CONFIRM past its 3-day deadline is cancelled (BR-4). */
  async expireUnconfirmed(now = new Date()): Promise<number> {
    const due = await this.prisma.order.findMany({
      where: { kind: 'READY', state: ReadyState.PENDING_CONFIRM, confirmDueAt: { lte: now } },
      select: { id: true },
    });
    let cancelled = 0;
    for (const { id } of due) {
      try {
        if (await this.cancelUnconfirmed(id, now)) cancelled += 1;
      } catch (err) {
        this.logger.error(`Could not cancel unconfirmed order ${id}: ${String(err)}`);
      }
    }
    return cancelled;
  }

  /** Alt-04 (daily): DELIVERED for 7 days without the buyer's confirmation completes (BR-7). */
  async autoComplete(now = new Date()): Promise<number> {
    const due = await this.prisma.order.findMany({
      where: {
        kind: 'READY',
        state: ReadyState.DELIVERED,
        deliveredAt: { lte: new Date(now.getTime() - AUTO_COMPLETE_MS) },
      },
      select: { id: true },
    });
    let completed = 0;
    for (const { id } of due) {
      try {
        if (await this.completeDelivered(id)) completed += 1;
      } catch (err) {
        this.logger.error(`Could not auto-complete order ${id}: ${String(err)}`);
      }
    }
    return completed;
  }

  private cancelUnconfirmed(orderId: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // The state and deadline are checked again on the row: the workshop may have just acted.
      const changed = await tx.order.updateMany({
        where: { id: orderId, state: ReadyState.PENDING_CONFIRM, confirmDueAt: { lte: now } },
        data: { state: ReadyState.CANCELLED },
      });
      if (changed.count === 0) return false;
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { shop: { select: { ownerId: true } } },
      });
      await restockOrder(tx, orderId);
      if (order.paymentState === PaymentState.PAID) {
        await this.refunds.queue(tx, orderId, 'CONFIRM_EXPIRED');
      }
      await tx.orderEvent.create({
        data: {
          orderId,
          action: 'CONFIRM_EXPIRED',
          fromState: ReadyState.PENDING_CONFIRM,
          toState: ReadyState.CANCELLED,
          reason: CONFIRM_EXPIRED_REASON,
        },
      });
      await this.outbox.emit(tx, {
        kind: 'READY_ORDER_CONFIRM_EXPIRED',
        subjectType: 'READY_ORDER',
        subjectId: orderId,
        operationKey: `order:${orderId}:confirm-expired`,
        actorId: null,
        beforeState: ReadyState.PENDING_CONFIRM,
        afterState: ReadyState.CANCELLED,
        recipients: [
          notice(
            order.buyerId,
            NotificationArea.BUYER,
            'NT-UC32-06',
            'Đơn hàng đã bị hủy',
            `Đơn hàng ${order.code} đã bị hủy do xưởng không xác nhận trong 3 ngày.`,
          ),
          notice(
            order.shop.ownerId,
            NotificationArea.SELLER,
            'NT-UC32-07',
            'Đơn hàng đã bị hủy',
            `Đơn hàng ${order.code} đã bị hủy do quá 3 ngày chưa được xác nhận.`,
          ),
        ],
      });
      return true;
    });
  }

  private completeDelivered(orderId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id: orderId, state: ReadyState.DELIVERED },
        data: { state: ReadyState.COMPLETED },
      });
      if (changed.count === 0) return false;
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { shop: { select: { ownerId: true } } },
      });
      await tx.orderEvent.create({
        data: {
          orderId,
          action: 'AUTO_COMPLETED',
          fromState: ReadyState.DELIVERED,
          toState: ReadyState.COMPLETED,
        },
      });
      await this.outbox.emit(tx, {
        kind: 'READY_ORDER_AUTO_COMPLETED',
        subjectType: 'READY_ORDER',
        subjectId: orderId,
        operationKey: `order:${orderId}:auto-completed`,
        actorId: null,
        beforeState: ReadyState.DELIVERED,
        afterState: ReadyState.COMPLETED,
        recipients: [
          notice(
            order.buyerId,
            NotificationArea.BUYER,
            'NT-UC32-05',
            'Đơn hàng đã hoàn tất',
            `Đơn hàng ${order.code} đã tự động hoàn tất.`,
          ),
          completedNotice(order.shop.ownerId, order.code),
        ],
      });
      return true;
    });
  }

  /**
   * Ids of the caller's orders matching `q` (UC-32 Data Fields "Tìm đơn"): order code, any item name
   * in the snapshot, the recipient's name and phone (workshop) or the shop name (buyer). Case and
   * Vietnamese accents are ignored through f_unaccent; LIKE wildcards in `q` are matched literally.
   */
  private async search(scope: Prisma.OrderWhereInput, role: Role, q: string): Promise<string[]> {
    const like = `%${f(q)}%`;
    const digits = q.replace(/\D/g, '');
    const owner =
      role === 'seller'
        ? Prisma.sql`o.shop_id = ${scope.shopId as string}::uuid`
        : Prisma.sql`o.buyer_id = ${scope.buyerId as string}::uuid`;
    const party =
      role === 'seller'
        ? Prisma.sql`f_unaccent(lower(o.recipient_snapshot->>'fullName')) LIKE f_unaccent(lower(${like})) ESCAPE '!'
            ${digits.length >= 3 ? Prisma.sql`OR o.recipient_snapshot->>'phone' LIKE ${`%${digits}%`}` : Prisma.empty}`
        : Prisma.sql`EXISTS (SELECT 1 FROM shops s WHERE s.id = o.shop_id
            AND f_unaccent(lower(s.name)) LIKE f_unaccent(lower(${like})) ESCAPE '!')`;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT o.id FROM orders o
      WHERE o.kind = 'READY' AND ${owner} AND (
        o.code ILIKE ${like} ESCAPE '!'
        OR EXISTS (SELECT 1 FROM order_lines l WHERE l.order_id = o.id
          AND f_unaccent(lower(l.product_snapshot->>'name')) LIKE f_unaccent(lower(${like})) ESCAPE '!')
        OR ${party}
      )`;
    return rows.map((r) => r.id);
  }

  /** Orders the caller may list; Admin and a wrong role get ERR-UC32-05 (Alt-11, BR-2). */
  private scope(user: AuthenticatedUser, role: Role): Prisma.OrderWhereInput {
    if (role === 'seller') {
      if (!user.shopId) throw notFound();
      return { shopId: user.shopId };
    }
    if (user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN') throw notFound();
    return { buyerId: user.id };
  }

  /** The order when the caller is its buyer or its workshop; otherwise ERR-UC32-05 (BR-10). */
  private async visible(user: AuthenticatedUser, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        kind: 'READY',
        OR: [{ buyerId: user.id }, ...(user.shopId ? [{ shopId: user.shopId }] : [])],
      },
      include: orderInclude,
    });
    if (!order) throw notFound();
    const role: Role = order.buyerId === user.id ? 'buyer' : 'seller';
    return { order, role };
  }
}

function firstItem(snapshot: Prisma.JsonValue | undefined) {
  const p = (snapshot ?? null) as ProductSnapshot | null;
  return p ? { name: p.name, image: p.image } : null;
}

function sellerFields(order: { recipientSnapshot: Prisma.JsonValue; note: string | null }) {
  const r = order.recipientSnapshot as unknown as RecipientSnapshot;
  return {
    recipientName: r.fullName,
    area: r.wardName
      ? [r.wardName, r.provinceName?.replace(/^(Thành phố|Tỉnh)\s+/, '')].filter(Boolean).join(', ')
      : null,
    hasNote: !!order.note,
  };
}

/** Escapes LIKE wildcards (with `!`) so `%` or `_` typed in the search box match themselves. */
function f(text: string) {
  return text.replace(/[!%_]/g, (c) => `!${c}`);
}

function notFound() {
  return new BusinessException(
    OrderError.NOT_FOUND,
    'Không tìm thấy đơn hàng hoặc bạn không có quyền xem đơn này.',
    HttpStatus.NOT_FOUND,
  );
}

/** Reject reason: 10–500 characters after trimming (Alt-08, BR-3). */
function validReason(value: unknown): string {
  const reason = typeof value === 'string' ? value.trim() : '';
  if (reason.length < 10 || reason.length > 500) {
    throw new BusinessException(
      OrderError.INVALID_REASON,
      'Vui lòng nhập lý do từ 10 đến 500 ký tự.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      { field: 'reason' },
    );
  }
  return reason;
}

function notice(
  userId: string,
  area: NotificationArea,
  template: OutboxTemplate,
  title: string,
  body: string,
): OutboxRecipient {
  return { userId, area, template, title, body };
}

/** NT-UC32-08, sent when the buyer confirms or the order completes by itself. */
function completedNotice(shopOwnerId: string, code: string) {
  return notice(
    shopOwnerId,
    NotificationArea.SELLER,
    'NT-UC32-08',
    'Đơn hàng đã hoàn tất',
    `Đơn hàng ${code} đã hoàn tất.`,
  );
}

/** The other side's notification for a manual action (Notifications table, BR-9). */
function noticeFor(
  action: OrderAction,
  order: { buyerId: string; code: string; shop: { ownerId: string } },
  reason: string | null,
): OutboxRecipient {
  const buyer = (template: OutboxTemplate, title: string, body: string) =>
    notice(order.buyerId, NotificationArea.BUYER, template, title, body);
  switch (action) {
    case 'CONFIRM':
      return buyer(
        'NT-UC32-01',
        'Xưởng đã xác nhận đơn',
        `Xưởng đã xác nhận đơn hàng ${order.code} và đang chuẩn bị hàng.`,
      );
    case 'REJECT':
      return buyer(
        'NT-UC32-02',
        'Xưởng đã từ chối đơn',
        `Xưởng đã từ chối đơn hàng ${order.code}. Lý do: ${(reason ?? '').replace(/[.!?。]+$/, '')}.`,
      );
    case 'START_DELIVERY':
      return buyer('NT-UC32-03', 'Đơn hàng đang giao', `Đơn hàng ${order.code} đang được giao.`);
    case 'MARK_DELIVERED':
      return buyer(
        'NT-UC32-04',
        'Đơn hàng đã giao',
        `Đơn hàng ${order.code} đã giao. Vui lòng xác nhận đã nhận hàng; đơn tự hoàn tất sau 7 ngày.`,
      );
    case 'CONFIRM_RECEIVED':
      return completedNotice(order.shop.ownerId, order.code);
  }
}
