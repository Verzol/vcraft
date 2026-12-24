import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  NotificationArea,
  PaymentAttemptStatus,
  PaymentState,
  Prisma,
  RefundState,
} from '@prisma/client';
import { OutboxRecipient, OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
  RefundResult,
} from '../payment/payment-gateway.interface';
import { ReadyState } from './order-view';

/** UC-33 BR-11: wait 1 min, 5 min, 15 min, 1 h, 6 h between attempts, then stop as FAILED. */
export const REFUND_RETRY_DELAYS_MS = [60_000, 300_000, 900_000, 3_600_000, 21_600_000];
/** Rows looked at per run, so one slow gateway cannot hold the job for long. */
const REFUND_BATCH = 20;

/** Why money goes back; part of the idempotency key (`payment_id + reason`, UC-33 BR-11). */
export type RefundReason =
  | 'SHOP_REJECTED'
  | 'CONFIRM_EXPIRED'
  | 'LATE_PAYMENT'
  | 'BUYER_CANCELLED'
  | 'SHOP_CANCELLED'
  | 'REQUEST_APPROVED';

const vnd = (amount: bigint | number) => `${Number(amount).toLocaleString('vi-VN')} ₫`;

/**
 * Refunds through the payment gateway (UC-33 Alt-08). A refund is queued in the same transaction
 * that cancels or rejects the order; the every-minute job sends it. Payment state turns REFUNDED
 * only when the gateway confirms (UC-33 BR-9, UC-32 AC-29). A failed refund never reopens the order.
 */
@Injectable()
export class RefundService {
  private readonly logger = new Logger(RefundService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
  ) {}

  /**
   * Queues a refund of the order's successful online payment (full amount or deposit), or of
   * `paymentId` when one transaction is meant (a late or second payment). A payment that already has
   * a refund is skipped, so an order paid twice never gets the same payment back twice.
   */
  async queue(
    tx: Prisma.TransactionClient,
    orderId: string,
    reason: RefundReason,
    paymentId?: string,
  ) {
    const paid = await tx.paymentAttempt.findFirst({
      where: {
        orderId,
        status: PaymentAttemptStatus.SUCCEEDED,
        ...(paymentId ? { id: paymentId } : { refunds: { none: {} } }),
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!paid) return null;
    const idempotencyKey = `${paid.id}:${reason}`;
    return tx.refund.upsert({
      where: { idempotencyKey },
      update: {},
      create: { paymentId: paid.id, reason, idempotencyKey, amount: paid.amount },
    });
  }

  /** Every minute: sends refunds that are due. Returns how many the gateway confirmed. */
  async processDue(now = new Date()): Promise<number> {
    const due = await this.prisma.refund.findMany({
      where: {
        state: RefundState.PENDING,
        OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
      },
      include: { payment: true },
      orderBy: { createdAt: 'asc' },
      take: REFUND_BATCH,
    });
    let succeeded = 0;
    for (const refund of due) {
      if (await this.send(refund, now)) succeeded += 1;
    }
    return succeeded;
  }

  private async send(
    refund: Prisma.RefundGetPayload<{ include: { payment: true } }>,
    now: Date,
  ): Promise<boolean> {
    const result = await this.attempt(refund);
    if (result.state === 'SUCCEEDED') {
      await this.markRefunded(refund.id, result.providerRef);
      return true;
    }
    // PENDING: the gateway accepted it and is still working. Keep asking at the longest interval
    // instead of giving up, since the money may already be on its way.
    const processing = result.state === 'PENDING';
    const last = REFUND_RETRY_DELAYS_MS[REFUND_RETRY_DELAYS_MS.length - 1];
    const delay = REFUND_RETRY_DELAYS_MS[refund.retryCount] ?? (processing ? last : undefined);
    const stop = delay === undefined || result.permanent === true;
    const error = (result.error ?? 'Refund still processing at the gateway').slice(0, 500);
    if (stop) {
      this.logger.error(`Refund ${refund.id} stopped as FAILED: ${error}`);
      await this.markFailed(refund.id, error, result.providerRef);
      return false;
    }
    this.logger.warn(`Refund ${refund.id} attempt ${refund.retryCount + 1} not done: ${error}`);
    await this.prisma.refund.update({
      where: { id: refund.id },
      data: {
        ...(refund.retryCount < REFUND_RETRY_DELAYS_MS.length
          ? { retryCount: { increment: 1 } }
          : {}),
        nextRetryAt: new Date(now.getTime() + delay),
        lastError: error,
        ...(result.providerRef ? { providerRef: result.providerRef } : {}),
      },
    });
    return false;
  }

  /**
   * One try. A refund that already reached the gateway is looked up first, so a resend on another
   * day never pays the buyer twice (BR-11); only a refund the gateway reports as failed is sent again.
   */
  private async attempt(
    refund: Prisma.RefundGetPayload<{ include: { payment: true } }>,
  ): Promise<RefundResult> {
    try {
      if (refund.providerRef) {
        const known = await this.gateway.queryRefund(refund.providerRef);
        if (known !== 'FAILED') return { state: known, providerRef: refund.providerRef };
      }
      // Same key on every try: the gateway treats a resend as the same refund (BR-11).
      return await this.gateway.refund({
        idempotencyKey: refund.idempotencyKey,
        paymentReference: refund.payment.reference,
        amount: refund.amount,
        reason: `vCraft hoan tien ${refund.reason}`,
      });
    } catch (err) {
      return { state: 'FAILED', error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Alt-10 step 2-3: no more retries. Order and payment state stay as they are; the buyer gets
   * NT-UC33-11 and the order page shows ERR-UC33-08. The refund stays in the UC-35 backlog.
   */
  private async markFailed(refundId: string, error: string, providerRef?: string) {
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.refund.updateMany({
        where: { id: refundId, state: RefundState.PENDING },
        data: {
          state: RefundState.FAILED,
          nextRetryAt: null,
          lastError: error,
          ...(providerRef ? { providerRef } : {}),
        },
      });
      if (changed.count === 0) return;
      const refund = await tx.refund.findUniqueOrThrow({
        where: { id: refundId },
        include: { payment: { include: { order: true } } },
      });
      const order = refund.payment.order;
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          action: 'REFUND_FAILED',
          fromState: order.state,
          toState: order.state,
        },
      });
      await this.outbox.emit(tx, {
        kind: `${order.kind}_ORDER_REFUND_FAILED`,
        subjectType: `${order.kind}_ORDER`,
        subjectId: order.id,
        operationKey: `refund:${refundId}:failed`,
        actorId: null,
        recipients: [
          {
            userId: order.buyerId,
            area: NotificationArea.BUYER,
            template: 'NT-UC33-11',
            title: 'Hoàn tiền chưa thành công',
            body: `Hoàn tiền cho đơn hàng ${order.code} chưa thành công. Vui lòng liên hệ Ban quản lý kèm mã đơn để được hỗ trợ.`,
          },
        ],
      });
    });
  }

  /** Gateway confirmed: refund SUCCEEDED, order REFUNDED, history, NT-UC33-08 and NT-UC33-09. */
  private async markRefunded(refundId: string, providerRef?: string) {
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.refund.updateMany({
        where: { id: refundId, state: RefundState.PENDING },
        data: {
          state: RefundState.SUCCEEDED,
          nextRetryAt: null,
          lastError: null,
          ...(providerRef ? { providerRef } : {}),
        },
      });
      if (changed.count === 0) return;
      const refund = await tx.refund.findUniqueOrThrow({
        where: { id: refundId },
        include: {
          payment: {
            include: {
              order: {
                include: {
                  shop: { select: { ownerId: true } },
                  events: { where: { toState: ReadyState.PENDING_CONFIRM }, take: 1 },
                },
              },
            },
          },
        },
      });
      const order = refund.payment.order;
      // A second payment goes back, but the order stays paid while it is live or still holds another
      // payment that was not refunded.
      const closed = order.state === ReadyState.CANCELLED || order.state === ReadyState.REJECTED;
      const held = await tx.paymentAttempt.count({
        where: {
          orderId: order.id,
          status: PaymentAttemptStatus.SUCCEEDED,
          refunds: { none: { state: RefundState.SUCCEEDED } },
        },
      });
      if (closed && held === 0) {
        await tx.order.update({
          where: { id: order.id },
          data: { paymentState: PaymentState.REFUNDED },
        });
      }
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          action: 'REFUNDED',
          fromState: order.state,
          toState: order.state,
        },
      });
      const recipients: OutboxRecipient[] = [
        {
          userId: order.buyerId,
          area: NotificationArea.BUYER,
          template: 'NT-UC33-08',
          title: 'Đã hoàn tiền',
          body: `Đã hoàn ${vnd(refund.amount)} cho đơn hàng ${order.code} về nguồn thanh toán ban đầu.`,
        },
      ];
      // The workshop hears about it only when it was told about the order (Alt-08 step 3); a custom
      // order is announced as soon as it is created (NT-UC20-02).
      if (order.kind === 'CUSTOM' || order.events.length > 0) {
        recipients.push({
          userId: order.shop.ownerId,
          area: NotificationArea.SELLER,
          template: 'NT-UC33-09',
          title: 'Đã hoàn tiền cho người mua',
          body: `Khoản thanh toán ${vnd(refund.amount)} của đơn hàng ${order.code} đã được hoàn cho người mua.`,
        });
      }
      await this.outbox.emit(tx, {
        kind: `${order.kind}_ORDER_REFUNDED`,
        subjectType: `${order.kind}_ORDER`,
        subjectId: order.id,
        operationKey: `refund:${refundId}:succeeded`,
        actorId: null,
        recipients,
      });
    });
  }
}
