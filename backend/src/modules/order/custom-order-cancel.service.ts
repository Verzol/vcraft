import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CancelRequestState,
  DepositHandling,
  NotificationArea,
  PaymentState,
  Prisma,
} from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxRecipient, OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CancelOrderDto, CancelRequestDto, ResolveCancelRequestDto } from './dto/order.dto';
import {
  canCancelCustom,
  cancelAccess,
  CancelError,
  CancelRole,
  closeCancelRequests,
  inSentence,
  notAllowed,
  notCancellable,
  stateChanged,
  validReason,
} from './order-cancel-rules';
import { OrderPaymentService } from './order-payment.service';
import { RefundReason, RefundService } from './refund.service';

type Tx = Prisma.TransactionClient;
type LockedOrder = Awaited<ReturnType<typeof lockOrder>>;

const DEPOSIT_BACK = 'Khoản cọc sẽ được hoàn lại.';

/**
 * UC-33 for custom orders: direct cancels (Alt-03, Alt-07) and the buyer's cancel request while the
 * workshop produces (Alt-04 to Alt-06, Alt-11). Everything is checked on the locked order row, the
 * same row UC-22 transitions and gateway results lock, so one of two racing actions wins (BR-12).
 * Lots and the sample product's stock are left alone (BR-8).
 */
@Injectable()
export class CustomOrderCancelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly refunds: RefundService,
    private readonly payments: OrderPaymentService,
  ) {}

  /** Alt-03 and Alt-07; the caller has already checked that `role` belongs to this order. */
  async cancel(user: AuthenticatedUser, orderId: string, role: CancelRole, dto: CancelOrderDto) {
    // A deposit the gateway took without telling us yet must be on record before the refund is decided.
    await this.payments.refresh(orderId);
    return this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      if (dto.fromState && dto.fromState !== order.state) throw stateChanged(order.state);
      if (!canCancelCustom(order, role)) throw notCancellable(order.state);
      const reason = validReason(dto.reason, role === 'seller');
      const refunded = order.paymentState === PaymentState.DEPOSIT_PAID;
      const action = role === 'buyer' ? 'BUYER_CANCEL' : 'SHOP_CANCEL';

      await closeCancelRequests(tx, orderId);
      const result = await this.close(
        tx,
        order,
        refunded ? (role === 'buyer' ? 'BUYER_CANCELLED' : 'SHOP_CANCELLED') : null,
      );
      await tx.orderEvent.create({
        data: {
          orderId,
          actorId: user.id,
          action,
          fromState: order.state,
          toState: 'CANCELLED',
          reason,
        },
      });
      const other =
        role === 'buyer'
          ? { userId: order.shop.ownerId, area: NotificationArea.SELLER }
          : { userId: order.buyerId, area: NotificationArea.BUYER };
      await this.notify(tx, user, order, action, `order:${orderId}:cancel`, 'CANCELLED', {
        ...other,
        template: 'NT-UC33-07',
        title: 'Đơn đặt riêng đã bị hủy',
        body: [
          `Đơn đặt riêng ${order.code} đã bị ${role === 'buyer' ? 'người mua' : 'xưởng'} hủy.`,
          role === 'seller' && reason ? `Lý do: ${inSentence(reason)}.` : '',
          refunded ? DEPOSIT_BACK : '',
        ]
          .filter(Boolean)
          .join(' '),
      });
      return result;
    });
  }

  /** Alt-04: `POST /orders/{id}/cancel-requests`. The order keeps being produced. */
  async request(user: AuthenticatedUser, orderId: string, dto: CancelRequestDto) {
    await this.requireRole(user, orderId, 'buyer');
    return this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      if (order.kind !== 'CUSTOM' || order.state !== 'IN_PRODUCTION')
        throw notCancellable(order.state);
      const pending = await tx.cancelRequest.findFirst({
        where: { orderId, state: CancelRequestState.PENDING_SHOP },
        select: { id: true },
      });
      if (pending) {
        throw new BusinessException(
          CancelError.REQUEST_PENDING,
          'Đơn hàng đã có yêu cầu hủy đang chờ xưởng phản hồi.',
          HttpStatus.CONFLICT,
        );
      }
      const reason = validReason(dto.reason, true);
      const request = await tx.cancelRequest.create({
        data: { orderId, requesterId: user.id, reason },
        select: { id: true, state: true },
      });
      await this.record(tx, user, order, 'CANCEL_REQUESTED', reason);
      await this.notify(
        tx,
        user,
        order,
        'CANCEL_REQUESTED',
        `cancel-request:${request.id}:sent`,
        order.state,
        {
          userId: order.shop.ownerId,
          area: NotificationArea.SELLER,
          template: 'NT-UC33-03',
          title: 'Người mua yêu cầu hủy đơn',
          body: `Người mua gửi yêu cầu hủy đơn đặt riêng ${order.code}. Vui lòng phản hồi.`,
        },
      );
      return request;
    });
  }

  /** Alt-11: the buyer takes the request back while the workshop has not answered. */
  async withdraw(user: AuthenticatedUser, orderId: string, requestId: string) {
    await this.requireRole(user, orderId, 'buyer');
    return this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      const request = await this.settle(tx, user, order, requestId, {
        state: CancelRequestState.WITHDRAWN,
      });
      await this.record(tx, user, order, 'CANCEL_WITHDRAWN', null);
      await this.notify(
        tx,
        user,
        order,
        'CANCEL_WITHDRAWN',
        `cancel-request:${requestId}:withdrawn`,
        order.state,
        {
          userId: order.shop.ownerId,
          area: NotificationArea.SELLER,
          template: 'NT-UC33-04',
          title: 'Người mua đã rút yêu cầu hủy',
          body: `Người mua đã rút yêu cầu hủy đơn đặt riêng ${order.code}.`,
        },
      );
      return request;
    });
  }

  /** Alt-05 (keep or refund the deposit) and Alt-06. */
  async resolve(
    user: AuthenticatedUser,
    orderId: string,
    requestId: string,
    dto: ResolveCancelRequestDto,
  ) {
    await this.requireRole(user, orderId, 'seller');
    return this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      return dto.decision === 'APPROVE'
        ? this.approve(tx, user, order, requestId, dto.depositHandling)
        : this.reject(tx, user, order, requestId, dto.reason);
    });
  }

  private async approve(
    tx: Tx,
    user: AuthenticatedUser,
    order: LockedOrder,
    requestId: string,
    choice: DepositHandling | undefined,
  ) {
    // BR-5: the workshop keeps the deposit for its materials unless it chooses to give it back.
    const handling =
      order.paymentState === PaymentState.DEPOSIT_PAID ? (choice ?? DepositHandling.KEEP) : null;
    const request = await this.settle(tx, user, order, requestId, {
      state: CancelRequestState.SHOP_APPROVED,
      depositHandling: handling,
    });
    await this.close(tx, order, handling === DepositHandling.REFUND ? 'REQUEST_APPROVED' : null);
    const now = Date.now();
    await this.record(tx, user, order, 'CANCEL_APPROVED', null, new Date(now));
    // A millisecond later, so the history always shows the decision before its result.
    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        actorId: user.id,
        action: 'CANCELLED',
        fromState: order.state,
        toState: 'CANCELLED',
        occurredAt: new Date(now + 1),
      },
    });
    const note =
      handling === DepositHandling.KEEP
        ? ' Xưởng giữ khoản cọc để bù nguyên liệu.'
        : handling === DepositHandling.REFUND
          ? ` ${DEPOSIT_BACK}`
          : '';
    await this.notify(
      tx,
      user,
      order,
      'CANCEL_APPROVED',
      `cancel-request:${requestId}:approved`,
      'CANCELLED',
      {
        userId: order.buyerId,
        area: NotificationArea.BUYER,
        template: 'NT-UC33-05',
        title: 'Xưởng đồng ý hủy đơn',
        body: `Xưởng đồng ý hủy đơn đặt riêng ${order.code}.${note}`,
      },
    );
    return request;
  }

  private async reject(
    tx: Tx,
    user: AuthenticatedUser,
    order: LockedOrder,
    requestId: string,
    given: unknown,
  ) {
    const reason = validReason(given, true);
    const request = await this.settle(tx, user, order, requestId, {
      state: CancelRequestState.SHOP_REJECTED,
      decisionReason: reason,
    });
    await this.record(tx, user, order, 'CANCEL_REJECTED', reason);
    await this.notify(
      tx,
      user,
      order,
      'CANCEL_REJECTED',
      `cancel-request:${requestId}:rejected`,
      order.state,
      {
        userId: order.buyerId,
        area: NotificationArea.BUYER,
        template: 'NT-UC33-06',
        title: 'Xưởng từ chối yêu cầu hủy',
        body: `Xưởng từ chối yêu cầu hủy đơn đặt riêng ${order.code}. Lý do: ${inSentence(reason)}. Đơn tiếp tục được sản xuất.`,
      },
    );
    return request;
  }

  /** Ends a pending request once; ERR-UC33-02 when the other side or the system was faster. */
  private async settle(
    tx: Tx,
    user: AuthenticatedUser,
    order: LockedOrder,
    requestId: string,
    data: Prisma.CancelRequestUncheckedUpdateManyInput & { state: CancelRequestState },
  ) {
    const request = await tx.cancelRequest.findFirst({
      where: { id: requestId, orderId: order.id },
      select: { id: true },
    });
    if (!request) throw notAllowed();
    const changed = await tx.cancelRequest.updateMany({
      where: { id: requestId, state: CancelRequestState.PENDING_SHOP },
      data: { ...data, resolvedBy: user.id, resolvedAt: new Date() },
    });
    if (changed.count === 0 || order.state !== 'IN_PRODUCTION') throw stateChanged(order.state);
    return { id: requestId, state: data.state };
  }

  /** The order becomes CANCELLED, open transactions close, and a paid deposit goes back if asked. */
  private async close(tx: Tx, order: LockedOrder, refund: RefundReason | null) {
    const result = await tx.order.update({
      where: { id: order.id },
      data: { state: 'CANCELLED' },
      select: { id: true, state: true, paymentState: true },
    });
    await tx.paymentAttempt.updateMany({
      where: { orderId: order.id, status: { in: ['INITIATED', 'PENDING'] } },
      data: { status: 'EXPIRED' },
    });
    if (refund) await this.refunds.queue(tx, order.id, refund);
    return result;
  }

  /** BR-15: a history step that does not change the order state. */
  private async record(
    tx: Tx,
    user: AuthenticatedUser,
    order: LockedOrder,
    action: string,
    reason: string | null,
    occurredAt = new Date(),
  ) {
    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        actorId: user.id,
        action,
        fromState: order.state,
        toState: order.state,
        reason,
        occurredAt,
      },
    });
  }

  private async notify(
    tx: Tx,
    user: AuthenticatedUser,
    order: LockedOrder,
    action: string,
    operationKey: string,
    afterState: string,
    recipient: OutboxRecipient,
  ) {
    await this.outbox.emit(tx, {
      kind: `CUSTOM_ORDER_${action}`,
      subjectType: 'CUSTOM_ORDER',
      subjectId: order.id,
      operationKey,
      actorId: user.id,
      beforeState: order.state,
      afterState,
      recipients: [recipient],
    });
  }

  private async requireRole(user: AuthenticatedUser, orderId: string, role: CancelRole) {
    const access = await cancelAccess(this.prisma, user, orderId);
    if (access.role !== role) throw notAllowed();
  }
}

async function lockOrder(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
  return tx.order.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      code: true,
      kind: true,
      state: true,
      paymentState: true,
      buyerId: true,
      shop: { select: { ownerId: true } },
    },
  });
}
