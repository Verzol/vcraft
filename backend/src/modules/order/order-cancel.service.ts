import { HttpStatus, Injectable } from '@nestjs/common';
import { NotificationArea, PaymentAttemptStatus, PaymentState, Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxRecipient, OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CancelLineDto, CancelOrderDto } from './dto/order.dto';
import { OrderManagementService } from './order-management.service';
import { OrderPaymentService } from './order-payment.service';
import { restockOrder } from './order-stock';
import { canCancel, OrderView, ProductSnapshot, READY_STATE_LABEL, ReadyState } from './order-view';
import { RefundService } from './refund.service';

export const CancelError = {
  NOT_CANCELLABLE: 'ERR-UC33-01',
  STATE_CHANGED: 'ERR-UC33-02',
  INVALID_REASON: 'ERR-UC33-03',
  NOT_ALLOWED: 'ERR-UC33-05',
  INVALID_RESTOCK: 'ERR-UC33-07',
} as const;

const REASON_MIN = 10;
const REASON_MAX = 500;
const OPEN_ATTEMPT: PaymentAttemptStatus[] = ['INITIATED', 'PENDING'];

type Role = 'buyer' | 'seller';
type LineRow = { id: string; productId: string | null; quantity: number; productSnapshot: unknown };

/**
 * UC-33 for ready orders: the buyer cancels while the order waits for payment or confirmation, the
 * workshop cancels while it prepares (BR-1). Ownership and state are checked on the locked row, so a
 * cancel racing a confirm has one winner (BR-12). Custom orders (Alt-03..07) come with UC-20..22.
 */
@Injectable()
export class OrderCancelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly refunds: RefundService,
    private readonly orders: OrderManagementService,
    private readonly payments: OrderPaymentService,
  ) {}

  /** `POST /orders/{id}/cancel`. */
  async cancel(user: AuthenticatedUser, orderId: string, dto: CancelOrderDto): Promise<OrderView> {
    const { role, state } = await this.roleOf(user, orderId);
    // Alt-02: the gateway may have taken the money without telling us yet. Ask first, so a paid
    // order moves on (and this cancel answers ERR-UC33-02) instead of stranding the payment.
    if (state === ReadyState.PENDING_PAYMENT) await this.payments.refresh(orderId);

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { shop: { select: { ownerId: true } }, lines: { orderBy: { id: 'asc' } } },
      });
      // Alt-14: the dialog showed an older state (the workshop confirmed, the system cancelled).
      if (dto.fromState && dto.fromState !== order.state) {
        throw new BusinessException(
          CancelError.STATE_CHANGED,
          'Đơn hàng vừa được cập nhật. Vui lòng xem lại trạng thái mới.',
          HttpStatus.CONFLICT,
          { state: order.state },
        );
      }
      if (!canCancel(order, role)) {
        throw new BusinessException(
          CancelError.NOT_CANCELLABLE,
          `Đơn hàng đang ở trạng thái ${READY_STATE_LABEL[order.state] ?? order.state} nên không thể hủy.`,
          HttpStatus.CONFLICT,
          { state: order.state },
        );
      }
      const reason = validReason(dto.reason, role === 'seller');
      const restock = role === 'seller' ? restockPlan(order.lines, dto.lines ?? []) : null;
      const from = order.state;

      await tx.order.update({ where: { id: orderId }, data: { state: ReadyState.CANCELLED } });
      if (restock) {
        await putBack(tx, restock);
      } else {
        await restockOrder(tx, orderId);
      }
      if (from === ReadyState.PENDING_PAYMENT) {
        // Alt-02: close the open transaction; a payment the gateway still reports goes to Alt-09.
        await tx.paymentAttempt.updateMany({
          where: { orderId, status: { in: OPEN_ATTEMPT } },
          data: { status: PaymentAttemptStatus.EXPIRED },
        });
      }
      const paid = order.paymentState === PaymentState.PAID;
      if (paid) {
        await this.refunds.queue(
          tx,
          orderId,
          role === 'buyer' ? 'BUYER_CANCELLED' : 'SHOP_CANCELLED',
        );
      }

      const action = role === 'buyer' ? 'BUYER_CANCEL' : 'SHOP_CANCEL';
      await tx.orderEvent.create({
        data: {
          orderId,
          actorId: user.id,
          action,
          fromState: from,
          toState: ReadyState.CANCELLED,
          reason,
        },
      });
      const damaged = restock ? damagedNote(restock) : null;
      if (damaged) {
        await tx.orderEvent.create({
          data: {
            orderId,
            actorId: user.id,
            action: 'DAMAGED',
            fromState: ReadyState.CANCELLED,
            toState: ReadyState.CANCELLED,
            reason: damaged,
          },
        });
      }

      const recipients: OutboxRecipient[] = [];
      if (role === 'seller') {
        recipients.push({
          userId: order.buyerId,
          area: NotificationArea.BUYER,
          template: 'NT-UC33-02',
          title: 'Xưởng đã hủy đơn hàng',
          body: [
            `Xưởng đã hủy đơn hàng ${order.code}. Lý do: ${(reason ?? '').replace(/[.!?]+$/, '')}.`,
            paid ? 'Số tiền đã thanh toán sẽ được hoàn lại.' : '',
          ]
            .filter(Boolean)
            .join(' '),
        });
      } else if (from === ReadyState.PENDING_CONFIRM) {
        // Alt-02: a PENDING_PAYMENT order never reached the workshop, so it is not told.
        recipients.push({
          userId: order.shop.ownerId,
          area: NotificationArea.SELLER,
          template: 'NT-UC33-01',
          title: 'Người mua đã hủy đơn',
          body: `Người mua đã hủy đơn hàng ${order.code}.`,
        });
      }
      await this.outbox.emit(tx, {
        kind: `READY_ORDER_${action}`,
        subjectType: 'READY_ORDER',
        subjectId: orderId,
        operationKey: `order:${orderId}:cancel`,
        actorId: user.id,
        beforeState: from,
        afterState: ReadyState.CANCELLED,
        recipients,
      });
    });
    return this.orders.detail(user, orderId);
  }

  /** Buyer or workshop of the order; anyone else, Admin included, gets ERR-UC33-05 (Alt-17). */
  private async roleOf(
    user: AuthenticatedUser,
    orderId: string,
  ): Promise<{ role: Role; state: string }> {
    const admin = user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN';
    const order = admin
      ? null
      : await this.prisma.order.findFirst({
          where: {
            id: orderId,
            kind: 'READY',
            OR: [{ buyerId: user.id }, ...(user.shopId ? [{ shopId: user.shopId }] : [])],
          },
          select: { buyerId: true, state: true },
        });
    if (!order) {
      // 404 like UC-32: the answer must not tell whether the order exists.
      throw new BusinessException(
        CancelError.NOT_ALLOWED,
        'Bạn không có quyền hủy đơn hàng này.',
        HttpStatus.NOT_FOUND,
      );
    }
    return { role: order.buyerId === user.id ? 'buyer' : 'seller', state: order.state };
  }
}

/** BR-7: required for the workshop; optional for the buyer, but 10–500 characters when given. */
function validReason(value: unknown, required: boolean): string | null {
  const reason = typeof value === 'string' ? value.trim() : '';
  if (!reason && !required) return null;
  if (reason.length < REASON_MIN || reason.length > REASON_MAX) {
    throw new BusinessException(
      CancelError.INVALID_REASON,
      'Vui lòng nhập lý do từ 10 đến 500 ký tự.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      { field: 'reason' },
    );
  }
  return reason;
}

interface RestockLine {
  line: LineRow;
  back: number;
}

/** Alt-01, Alt-19: an integer from 0 to the ordered quantity per line; lines not sent go back in full. */
function restockPlan(lines: LineRow[], input: CancelLineDto[]): RestockLine[] {
  const given = new Map(input.map((l) => [l.lineId, l.restockQty]));
  return lines.map((line) => {
    const raw = given.has(line.id) ? given.get(line.id) : line.quantity;
    const back =
      typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
    if (!Number.isInteger(back) || back < 0 || back > line.quantity) {
      const name = (line.productSnapshot as ProductSnapshot).name;
      throw new BusinessException(
        CancelError.INVALID_RESTOCK,
        `Số lượng trả về của ${name} phải là số nguyên từ 0 đến ${line.quantity}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        { lineId: line.id, quantity: line.quantity },
      );
    }
    return { line, back };
  });
}

/** BR-3: only what the workshop declared goes back on sale; `restocked_qty` keeps the split. */
async function putBack(tx: Prisma.TransactionClient, plan: RestockLine[]) {
  for (const { line, back } of plan) {
    if (back > 0 && line.productId) {
      await tx.product.update({
        where: { id: line.productId },
        data: { availableQty: { increment: back } },
      });
    }
    await tx.orderLine.update({ where: { id: line.id }, data: { restockedQty: back } });
  }
}

/** History line for the damaged quantities, e.g. "Giỏ mây đan hoa cúc: 1"; null when none. */
function damagedNote(plan: RestockLine[]): string | null {
  const parts = plan
    .filter(({ line, back }) => back < line.quantity)
    .map(
      ({ line, back }) =>
        `${(line.productSnapshot as ProductSnapshot).name}: ${line.quantity - back}`,
    );
  if (parts.length === 0) return null;
  const text = parts.join('; ');
  return text.length > REASON_MAX ? `${text.slice(0, REASON_MAX - 1)}…` : text;
}
