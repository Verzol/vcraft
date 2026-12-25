import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  NotificationArea,
  Order,
  PaymentAttemptStatus,
  PaymentPurpose,
  PaymentState,
  Prisma,
} from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { OutboxRecipient, OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
  PaymentWebhookEvent,
  ProviderPaymentStatus,
} from '../payment/payment-gateway.interface';
import { vnDatePrefix } from '../payment/zalopay-payment.gateway';
import { restockOrder } from './order-stock';
import { CONFIRM_WINDOW_MS, orderInclude, OrderView, ReadyState, toOrderView } from './order-view';
import { RefundService } from './refund.service';

export const PaymentError = {
  GATEWAY_DOWN: 'ERR-UC31-06',
  CANNOT_RETRY: 'ERR-UC31-09',
} as const;

export const DepositError = {
  NOT_PAID: 'ERR-UC20-04',
  CANNOT_RETRY: 'ERR-UC20-07',
} as const;

const OPEN_ATTEMPT: PaymentAttemptStatus[] = [
  PaymentAttemptStatus.INITIATED,
  PaymentAttemptStatus.PENDING,
];

interface TransactionInput {
  purpose: PaymentPurpose;
  amount: bigint;
  expiresAt: Date | null;
  description: string;
  returnUrl: string;
  onDown: () => BusinessException;
}

/**
 * UC-31 online payment (Alt-02, Alt-03, Alt-04, Alt-14). Only results verified by the backend count
 * (BR-7): a signed webhook, or the gateway's own status lookup. Closing the gateway page is not a failure.
 * Deposits of custom orders (UC-20 step 8-9, UC-33 Alt-20) go through the same transactions.
 */
@Injectable()
export class OrderPaymentService {
  private readonly logger = new Logger(OrderPaymentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly refunds: RefundService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
  ) {}

  /**
   * Opens a gateway transaction for the whole order amount (Alt-02 step 1); returns the pay URL, or
   * null when the order has been paid meanwhile.
   */
  async startPayment(orderId: string): Promise<string | null> {
    return this.openTransaction(orderId, (order) => {
      if (order.paymentState === PaymentState.PAID) return null;
      if (
        order.state !== ReadyState.PENDING_PAYMENT ||
        !order.paymentDueAt ||
        order.paymentDueAt <= new Date()
      ) {
        throw cannotRetry();
      }
      return {
        purpose: 'FULL_ORDER',
        amount: order.amount,
        expiresAt: order.paymentDueAt,
        description: `vCraft - Thanh toán đơn hàng ${order.code}`,
        returnUrl: `/checkout/result/${order.id}`,
        onDown: () =>
          new BusinessException(
            PaymentError.GATEWAY_DOWN,
            'Hiện chưa kết nối được cổng thanh toán. Vui lòng thử lại.',
            HttpStatus.BAD_GATEWAY,
          ),
      };
    });
  }

  /**
   * UC-20 step 8 and Alt-06: opens a deposit transaction of a custom order and returns the pay URL.
   * Asks the gateway about earlier transactions first; null when one of them went through after all.
   * The caller checks that the order belongs to the buyer.
   */
  async startDeposit(orderId: string): Promise<string | null> {
    await this.refresh(orderId);
    return this.openTransaction(orderId, (order) => {
      if (
        order.state === 'PENDING_PRODUCTION' &&
        order.paymentState === PaymentState.DEPOSIT_PAID
      ) {
        return null;
      }
      if (
        order.kind !== 'CUSTOM' ||
        order.state !== 'PENDING_PRODUCTION' ||
        order.paymentState !== PaymentState.UNPAID ||
        order.depositDue <= 0n ||
        !order.depositDueAt ||
        order.depositDueAt <= new Date()
      ) {
        throw new BusinessException(
          DepositError.CANNOT_RETRY,
          'Không thể thanh toán lại tiền cọc vì đơn đã quá hạn thanh toán, đã đặt cọc hoặc đã bị hủy.',
          HttpStatus.CONFLICT,
        );
      }
      return {
        purpose: 'DEPOSIT',
        amount: order.depositDue,
        expiresAt: order.depositDueAt,
        description: `vCraft - Đặt cọc đơn đặt riêng ${order.code}`,
        returnUrl: `/custom-orders/${order.id}?deposit=return`,
        onDown: () =>
          new BusinessException(
            DepositError.NOT_PAID,
            'Chưa thanh toán được tiền cọc. Đơn đã được tạo, bạn có thể thanh toán lại trong chi tiết đơn.',
            HttpStatus.BAD_GATEWAY,
          ),
      };
    });
  }

  /** `prepare` sees the locked order: it returns what to charge, null when already paid, or throws. */
  private async openTransaction(
    orderId: string,
    prepare: (order: Order) => TransactionInput | null,
  ): Promise<string | null> {
    const opened = await this.prisma.$transaction(async (tx) => {
      // Parallel retries would count the same attempts and build the same reference without this lock.
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { _count: { select: { paymentAttempts: true } } },
      });
      const input = prepare(order);
      if (!input) return null;
      // yyMMdd + order code digits + 2-digit attempt, e.g. 2612122026001001: unique, digits only and
      // short, as ZaloPay's app_trans_id requires (format yyMMddxxxxxxxxx, max 40). MH-2026-0001 and
      // DR-2026-0001 have the same digits, so custom orders get a 9 in front of theirs.
      const attemptNo = String(order._count.paymentAttempts + 1).padStart(2, '0');
      const kindDigit = order.kind === 'CUSTOM' ? '9' : '';
      const reference = `${vnDatePrefix()}${kindDigit}${order.code.replace(/\D/g, '')}${attemptNo}`;
      const attempt = await tx.paymentAttempt.create({
        data: {
          orderId: order.id,
          provider: this.gateway.provider,
          reference,
          purpose: input.purpose,
          amount: input.amount,
          expiresAt: input.expiresAt,
        },
      });
      return { attempt, reference, input };
    });
    if (!opened) return null;
    // The gateway is called after the commit, so a slow answer never holds the order row.
    const { attempt, reference, input } = opened;
    try {
      const { payUrl } = await this.gateway.createPayment({
        reference,
        amount: input.amount,
        description: input.description,
        returnUrl: input.returnUrl,
        expiresAt: input.expiresAt ?? new Date(),
      });
      await this.prisma.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: PaymentAttemptStatus.PENDING },
      });
      return payUrl;
    } catch (err) {
      this.logger.warn(`Gateway could not open ${reference}: ${String(err)}`);
      await this.prisma.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: PaymentAttemptStatus.FAILED },
      });
      throw input.onDown();
    }
  }

  /**
   * `POST /orders/{id}/payment-retry` (Alt-03 step 2): asks the gateway about the last transaction
   * first, so a payment that already went through is never charged twice.
   */
  async retry(
    buyerId: string,
    orderId: string,
  ): Promise<{ order: OrderView; payUrl: string | null }> {
    const order = await this.ownOrder(buyerId, orderId);
    if (order.state !== ReadyState.PENDING_PAYMENT) throw cannotRetry();
    await this.refresh(order.id);
    const fresh = await this.ownOrder(buyerId, orderId);
    // The earlier transaction went through after all: no new one (Alt-03 step 2).
    if (fresh.paymentState === PaymentState.PAID) {
      return { order: toOrderView(fresh), payUrl: null };
    }
    if (
      fresh.state !== ReadyState.PENDING_PAYMENT ||
      !fresh.paymentDueAt ||
      fresh.paymentDueAt <= new Date()
    ) {
      throw cannotRetry();
    }
    const payUrl = await this.startPayment(order.id);
    return { order: toOrderView(await this.ownOrder(buyerId, orderId)), payUrl };
  }

  /** `GET /orders/{id}/payment-status` (Alt-14 "Kiểm tra lại kết quả"). */
  async status(buyerId: string, orderId: string): Promise<OrderView> {
    const order = await this.ownOrder(buyerId, orderId);
    await this.refresh(order.id);
    return toOrderView(await this.ownOrder(buyerId, orderId));
  }

  /** Looks up open transactions of an order with the gateway and applies any final result. */
  async refresh(orderId: string): Promise<void> {
    const open = await this.prisma.paymentAttempt.findMany({
      where: { orderId, status: { in: OPEN_ATTEMPT } },
      orderBy: { createdAt: 'desc' },
    });
    for (const attempt of open) {
      let status: ProviderPaymentStatus;
      try {
        status = await this.gateway.queryStatus(attempt.reference);
      } catch (err) {
        this.logger.warn(`Status lookup failed for ${attempt.reference}: ${String(err)}`);
        continue;
      }
      if (status !== 'PENDING') await this.apply(attempt.reference, status, attempt.amount);
    }
  }

  /** `POST /payments/webhooks/{provider}`: verified result from the gateway. */
  async handleWebhook(
    provider: string,
    body: unknown,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<unknown> {
    if (provider !== this.gateway.provider) {
      throw new BusinessException(SysError.NOT_FOUND, 'Không tìm thấy.', HttpStatus.NOT_FOUND);
    }
    const event: PaymentWebhookEvent | null = await this.gateway.parseWebhook(body, headers);
    if (!event) {
      if (this.gateway.webhookRejection) return this.gateway.webhookRejection;
      throw new BusinessException(
        SysError.BAD_REQUEST,
        'Chữ ký không hợp lệ.',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.apply(event.reference, event.status, event.amount);
    return event.acknowledgement;
  }

  /**
   * Applies a final provider result once. Success moves a PENDING_PAYMENT order to PENDING_CONFIRM
   * (Alt-02 step 3-4), or marks the deposit of a custom order as paid (UC-20 step 9); an amount that
   * differs from ours is ignored.
   */
  async apply(reference: string, status: ProviderPaymentStatus, amount: bigint): Promise<void> {
    const attempt = await this.prisma.paymentAttempt.findUnique({ where: { reference } });
    if (!attempt) {
      this.logger.warn(`Payment result for unknown reference ${reference}`);
      return;
    }
    if (status === 'SUCCEEDED' && amount !== attempt.amount) {
      this.logger.error(
        `Amount mismatch for ${reference}: got ${amount}, expected ${attempt.amount}`,
      );
      return;
    }
    if (status === 'PENDING') return;

    await this.prisma.$transaction(async (tx) => {
      // Order row first, like every cancel path, so a webhook racing a cancel cannot deadlock.
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${attempt.orderId}::uuid FOR UPDATE`;
      const changed = await tx.paymentAttempt.updateMany({
        // The gateway has the last word on money: a success also overrides an attempt we expired,
        // so a late payment is on record for the refund (UC-31 AC-09, UC-33 Alt-09).
        where: {
          id: attempt.id,
          status: {
            in: status === 'SUCCEEDED' ? [...OPEN_ATTEMPT, 'EXPIRED', 'FAILED'] : OPEN_ATTEMPT,
          },
        },
        data: { status: status as PaymentAttemptStatus },
      });
      if (changed.count === 0 || status !== 'SUCCEEDED') return;
      const paid =
        attempt.purpose === 'DEPOSIT'
          ? await this.markDepositPaid(tx, attempt.orderId)
          : await this.markPaid(tx, attempt.orderId);
      if (!paid) {
        // Paid after the order was cancelled, or a second payment of a live order: refund exactly
        // this transaction (UC-33 Alt-09).
        this.logger.warn(`Late payment ${reference} for an order no longer awaiting payment`);
        await this.recordLatePayment(tx, attempt.orderId, attempt.purpose);
        await this.refunds.queue(tx, attempt.orderId, 'LATE_PAYMENT', attempt.id);
      }
    });
  }

  /**
   * UC-33 Alt-09, BR-15: a cancelled order shows the money it received (PAID or DEPOSIT_PAID until
   * the refund is confirmed) and its history says so. A live order is already paid and only gets the
   * refund.
   */
  private async recordLatePayment(
    tx: Prisma.TransactionClient,
    orderId: string,
    purpose: PaymentPurpose,
  ) {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.state !== ReadyState.CANCELLED) return;
    await tx.order.update({
      where: { id: orderId },
      data: {
        paymentState: purpose === 'DEPOSIT' ? PaymentState.DEPOSIT_PAID : PaymentState.PAID,
      },
    });
    await tx.orderEvent.create({
      data: {
        orderId,
        action: 'LATE_PAYMENT',
        fromState: order.state,
        toState: order.state,
      },
    });
  }

  /** PENDING_PAYMENT → PENDING_CONFIRM, paid; NT-UC31-02 to the buyer, NT-UC31-01 to the workshop. */
  private async markPaid(tx: Prisma.TransactionClient, orderId: string): Promise<boolean> {
    const now = new Date();
    const updated = await tx.order.updateMany({
      where: { id: orderId, state: ReadyState.PENDING_PAYMENT },
      data: {
        state: ReadyState.PENDING_CONFIRM,
        paymentState: PaymentState.PAID,
        confirmDueAt: new Date(now.getTime() + CONFIRM_WINDOW_MS),
      },
    });
    if (updated.count === 0) return false;
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { shop: { select: { ownerId: true } } },
    });
    await tx.orderEvent.create({
      data: {
        orderId,
        action: 'PAID',
        fromState: ReadyState.PENDING_PAYMENT,
        toState: ReadyState.PENDING_CONFIRM,
      },
    });
    await this.outbox.emit(tx, {
      kind: 'READY_ORDER_PAID',
      subjectType: 'READY_ORDER',
      subjectId: orderId,
      operationKey: `order:${orderId}:paid`,
      // Gateway result (webhook or status lookup): no person acted, so nobody is left out.
      actorId: null,
      beforeState: ReadyState.PENDING_PAYMENT,
      afterState: ReadyState.PENDING_CONFIRM,
      recipients: [
        {
          userId: order.buyerId,
          area: NotificationArea.BUYER,
          template: 'NT-UC31-02',
          title: 'Thanh toán thành công',
          body: `Đơn hàng ${order.code} đã thanh toán thành công và đang chờ xưởng xác nhận.`,
        },
        newOrderNotice(order.shop.ownerId, order.code, 'đã thanh toán online'),
      ],
    });
    return true;
  }

  /** UC-20 step 9: the order stays PENDING_PRODUCTION, DEPOSIT_PAID; NT-UC20-05 to the workshop. */
  private async markDepositPaid(tx: Prisma.TransactionClient, orderId: string): Promise<boolean> {
    const updated = await tx.order.updateMany({
      where: { id: orderId, state: 'PENDING_PRODUCTION', paymentState: PaymentState.UNPAID },
      data: { paymentState: PaymentState.DEPOSIT_PAID },
    });
    if (updated.count === 0) return false;
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { shop: { select: { ownerId: true } } },
    });
    await tx.orderEvent.create({
      data: {
        orderId,
        action: 'DEPOSIT_PAID',
        fromState: 'PENDING_PRODUCTION',
        toState: 'PENDING_PRODUCTION',
      },
    });
    await this.outbox.emit(tx, {
      kind: 'CUSTOM_ORDER_DEPOSIT_PAID',
      subjectType: 'CUSTOM_ORDER',
      subjectId: orderId,
      operationKey: `order:${orderId}:deposit-paid`,
      actorId: null,
      beforeState: 'PENDING_PRODUCTION',
      afterState: 'PENDING_PRODUCTION',
      recipients: [
        {
          userId: order.shop.ownerId,
          area: NotificationArea.SELLER,
          template: 'NT-UC20-05',
          title: 'Đã nhận tiền cọc',
          body: `Buyer đã đặt cọc ${Number(order.depositDue).toLocaleString('vi-VN')} đồng cho đơn ${order.code}. Bạn có thể bắt đầu sản xuất.`,
        },
      ],
    });
    return true;
  }

  /**
   * UC-33 Alt-20 (every minute): checks open deposit transactions with the gateway first (BR-7),
   * then cancels custom orders whose deposit is still unpaid past `deposit_due_at`.
   */
  async expireDeposits(now = new Date()): Promise<number> {
    const pending = await this.prisma.order.findMany({
      where: {
        kind: 'CUSTOM',
        state: 'PENDING_PRODUCTION',
        paymentState: PaymentState.UNPAID,
        depositDue: { gt: 0 },
      },
      select: { id: true, depositDueAt: true },
    });
    let cancelled = 0;
    for (const order of pending) {
      await this.refresh(order.id);
      if (!order.depositDueAt || order.depositDueAt > now) continue;
      if (await this.cancelUndeposited(order.id)) cancelled += 1;
    }
    return cancelled;
  }

  private cancelUndeposited(orderId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // The deposit may have arrived, or a side may have cancelled, since the order was listed.
      const updated = await tx.order.updateMany({
        where: { id: orderId, state: 'PENDING_PRODUCTION', paymentState: PaymentState.UNPAID },
        data: { state: 'CANCELLED' },
      });
      if (updated.count === 0) return false;
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { shop: { select: { ownerId: true } } },
      });
      await tx.paymentAttempt.updateMany({
        where: { orderId, status: { in: OPEN_ATTEMPT } },
        data: { status: PaymentAttemptStatus.EXPIRED },
      });
      await tx.orderEvent.create({
        data: {
          orderId,
          action: 'DEPOSIT_EXPIRED',
          fromState: 'PENDING_PRODUCTION',
          toState: 'CANCELLED',
          reason: 'Quá hạn đặt cọc',
        },
      });
      const notice = {
        template: 'NT-UC33-10' as const,
        title: 'Đơn đặt riêng đã tự hủy',
        body: `Đơn đặt riêng ${order.code} đã tự hủy do quá hạn thanh toán đặt cọc.`,
      };
      await this.outbox.emit(tx, {
        kind: 'CUSTOM_ORDER_DEPOSIT_EXPIRED',
        subjectType: 'CUSTOM_ORDER',
        subjectId: orderId,
        operationKey: `order:${orderId}:deposit-expired`,
        actorId: null,
        beforeState: 'PENDING_PRODUCTION',
        afterState: 'CANCELLED',
        recipients: [
          { userId: order.buyerId, area: NotificationArea.BUYER, ...notice },
          { userId: order.shop.ownerId, area: NotificationArea.SELLER, ...notice },
        ],
      });
      return true;
    });
  }

  /**
   * Alt-04 (every minute): checks open transactions with the gateway first (BR-7), then cancels
   * PENDING_PAYMENT orders past their 15-minute deadline and puts their quantities back.
   */
  async expireOverdue(now = new Date()): Promise<number> {
    const pending = await this.prisma.order.findMany({
      where: { kind: 'READY', state: ReadyState.PENDING_PAYMENT },
      select: { id: true, paymentDueAt: true },
    });
    let cancelled = 0;
    for (const order of pending) {
      await this.refresh(order.id);
      if (!order.paymentDueAt || order.paymentDueAt > now) continue;
      if (await this.cancelUnpaid(order.id)) cancelled += 1;
    }
    return cancelled;
  }

  private cancelUnpaid(orderId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: orderId, state: ReadyState.PENDING_PAYMENT },
        data: { state: ReadyState.CANCELLED },
      });
      if (updated.count === 0) return false;
      const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
      await restockOrder(tx, orderId);
      await tx.paymentAttempt.updateMany({
        where: { orderId, status: { in: OPEN_ATTEMPT } },
        data: { status: PaymentAttemptStatus.EXPIRED },
      });
      await tx.orderEvent.create({
        data: {
          orderId,
          action: 'PAYMENT_EXPIRED',
          fromState: ReadyState.PENDING_PAYMENT,
          toState: ReadyState.CANCELLED,
          reason: 'Quá hạn thanh toán',
        },
      });
      await this.outbox.emit(tx, {
        kind: 'READY_ORDER_PAYMENT_EXPIRED',
        subjectType: 'READY_ORDER',
        subjectId: orderId,
        operationKey: `order:${orderId}:payment-expired`,
        actorId: null,
        beforeState: ReadyState.PENDING_PAYMENT,
        afterState: ReadyState.CANCELLED,
        recipients: [
          {
            userId: order.buyerId,
            area: NotificationArea.BUYER,
            template: 'NT-UC31-03',
            title: 'Đơn hàng đã bị hủy',
            body: `Đơn hàng ${order.code} đã bị hủy do quá hạn thanh toán.`,
          },
        ],
      });
      return true;
    });
  }

  async ownOrder(buyerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, buyerId, kind: 'READY' },
      include: orderInclude,
    });
    if (!order) {
      throw new BusinessException(
        SysError.NOT_FOUND,
        'Không tìm thấy đơn hàng.',
        HttpStatus.NOT_FOUND,
      );
    }
    return order;
  }
}

/** NT-UC31-01; no recipient name, phone or address in the text (BR-12). */
export function newOrderNotice(
  shopOwnerId: string,
  code: string,
  paymentNote: string,
): OutboxRecipient {
  return {
    userId: shopOwnerId,
    area: NotificationArea.SELLER,
    template: 'NT-UC31-01',
    title: 'Có đơn hàng mới',
    body: `Có đơn hàng mới ${code} (${paymentNote}). Vui lòng xác nhận trong 3 ngày.`,
  };
}

function cannotRetry() {
  return new BusinessException(
    PaymentError.CANNOT_RETRY,
    'Không thể thanh toán lại vì đơn hàng đã quá hạn thanh toán, đã thanh toán hoặc đã bị hủy.',
    HttpStatus.CONFLICT,
  );
}
