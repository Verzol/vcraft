import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { PaymentState, Prisma, RefundState } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { JobsService } from '../jobs/jobs.service';

export type DemoDeadline = 'PAYMENT' | 'CONFIRM' | 'DEPOSIT' | 'AUTO_COMPLETE' | 'REFUND';

export interface DemoStatus {
  enabled: boolean;
  /** When demo mode turns itself off; null while it is off. */
  until: string | null;
}

export interface DemoOrderView {
  code: string;
  kind: 'READY' | 'CUSTOM';
  state: string;
  paymentState: PaymentState;
  shopName: string;
  buyerName: string;
  refundState: RefundState | null;
  /** The deadline the order is waiting for; null when nothing is left to skip. */
  deadline: { type: DemoDeadline; dueAt: string } | null;
}

const orderSelect = {
  id: true,
  code: true,
  kind: true,
  state: true,
  paymentState: true,
  depositDue: true,
  paymentDueAt: true,
  confirmDueAt: true,
  depositDueAt: true,
  deliveredAt: true,
  shop: { select: { name: true } },
  buyer: { select: { fullName: true } },
  paymentAttempts: {
    select: {
      refunds: { select: { id: true, state: true, nextRetryAt: true, createdAt: true } },
    },
  },
} satisfies Prisma.OrderSelect;
type DemoOrder = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

const AUTO_COMPLETE_MS = 7 * 24 * 60 * 60 * 1000;
/** Long enough for a demo; a forgotten switch turns itself off. */
export const DEMO_SESSION_MS = 4 * 60 * 60 * 1000;
const JOB_RETRIES = 5;

/**
 * Demo tool (VCR-41), only while the SUPER_ADMIN has demo mode on: moves one order's own deadline
 * into the past and runs the background job that handles it. The job does the real work, so stock, refunds, history
 * and notifications are the same as when the deadline passes by itself.
 */
@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);
  /** Pause before asking again for a job that its own timer is running; tests set it to 0. */
  retryDelayMs = 1000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
  ) {}

  async status(actorId: string): Promise<DemoStatus> {
    const account = await this.prisma.account.findUniqueOrThrow({
      where: { id: actorId },
      select: { demoUntil: true },
    });
    return toStatus(account.demoUntil);
  }

  async setEnabled(actorId: string, enabled: boolean): Promise<DemoStatus> {
    const { demoUntil } = await this.prisma.account.update({
      where: { id: actorId },
      data: { demoUntil: enabled ? new Date(Date.now() + DEMO_SESSION_MS) : null },
      select: { demoUntil: true },
    });
    this.logger.warn(`Demo mode ${enabled ? 'on' : 'off'} by ${actorId}`);
    return toStatus(demoUntil);
  }

  async find(code: string, actorId: string): Promise<DemoOrderView> {
    await this.requireOn(actorId);
    return toView(await this.load(code));
  }

  async fastForward(
    code: string,
    actorId: string,
  ): Promise<{ before: DemoOrderView; after: DemoOrderView }> {
    await this.requireOn(actorId);
    const order = await this.load(code);
    const before = toView(order);
    if (!before.deadline) {
      throw conflict('Đơn này không còn hạn nào để tua.');
    }
    this.logger.warn(`Demo: ${actorId} skips ${before.deadline.type} of ${order.code}`);
    await this.expire(order, before.deadline.type);
    await this.run(jobFor(order, before.deadline.type));
    await this.run('outbox.dispatch');
    return { before, after: toView(await this.load(code)) };
  }

  private async requireOn(actorId: string): Promise<void> {
    if (!(await this.status(actorId)).enabled) throw conflict('Chế độ demo đang tắt.');
  }

  private async load(code: string): Promise<DemoOrder> {
    const order = await this.prisma.order.findUnique({
      where: { code: code.trim().toUpperCase() },
      select: orderSelect,
    });
    if (!order) throw notFound();
    return order;
  }

  /** The state is checked again in the update: someone may act on the order at the same moment. */
  private async expire(order: DemoOrder, type: DemoDeadline): Promise<void> {
    const past = new Date(Date.now() - 1000);
    const where = { id: order.id, state: order.state };
    switch (type) {
      case 'PAYMENT':
        await this.prisma.order.updateMany({ where, data: { paymentDueAt: past } });
        return;
      case 'CONFIRM':
        await this.prisma.order.updateMany({ where, data: { confirmDueAt: past } });
        return;
      case 'DEPOSIT':
        await this.prisma.order.updateMany({ where, data: { depositDueAt: past } });
        return;
      case 'AUTO_COMPLETE':
        await this.prisma.order.updateMany({
          where,
          data: { deliveredAt: new Date(past.getTime() - AUTO_COMPLETE_MS) },
        });
        return;
      case 'REFUND':
        await this.prisma.refund.updateMany({
          where: { payment: { orderId: order.id }, state: RefundState.PENDING },
          data: { nextRetryAt: past },
        });
    }
  }

  private async run(job: string): Promise<void> {
    for (let i = 0; i < JOB_RETRIES; i++) {
      const result = await this.jobs.runJob(job);
      if (result.status !== 'skipped') return;
      // The job's own timer is running it and may have listed its orders before this change.
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs));
    }
  }
}

function pendingRefund(order: DemoOrder) {
  return order.paymentAttempts
    .flatMap((p) => p.refunds)
    .find((r) => r.state === RefundState.PENDING);
}

function deadlineOf(order: DemoOrder): { type: DemoDeadline; dueAt: Date } | null {
  if (order.state === 'PENDING_PAYMENT' && order.paymentDueAt) {
    return { type: 'PAYMENT', dueAt: order.paymentDueAt };
  }
  if (order.state === 'PENDING_CONFIRM' && order.confirmDueAt) {
    return { type: 'CONFIRM', dueAt: order.confirmDueAt };
  }
  if (
    order.kind === 'CUSTOM' &&
    order.state === 'PENDING_PRODUCTION' &&
    order.paymentState === PaymentState.UNPAID &&
    order.depositDue > 0n &&
    order.depositDueAt
  ) {
    return { type: 'DEPOSIT', dueAt: order.depositDueAt };
  }
  if (order.state === 'DELIVERED' && order.deliveredAt) {
    return {
      type: 'AUTO_COMPLETE',
      dueAt: new Date(order.deliveredAt.getTime() + AUTO_COMPLETE_MS),
    };
  }
  const refund = pendingRefund(order);
  return refund ? { type: 'REFUND', dueAt: refund.nextRetryAt ?? refund.createdAt } : null;
}

function jobFor(order: DemoOrder, type: DemoDeadline): string {
  switch (type) {
    case 'PAYMENT':
      return 'order.cancel-unpaid-online';
    case 'CONFIRM':
      return 'order.expire-unconfirmed';
    case 'DEPOSIT':
      return 'order.expire-deposits';
    case 'AUTO_COMPLETE':
      return order.kind === 'CUSTOM' ? 'quotation.auto-complete' : 'order.auto-complete';
    case 'REFUND':
      return 'order.send-refunds';
  }
}

function toView(order: DemoOrder): DemoOrderView {
  const deadline = deadlineOf(order);
  const refunds = order.paymentAttempts.flatMap((p) => p.refunds);
  const latest = refunds.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  return {
    code: order.code,
    kind: order.kind,
    state: order.state,
    paymentState: order.paymentState,
    shopName: order.shop.name,
    buyerName: order.buyer.fullName,
    refundState: latest?.state ?? null,
    deadline: deadline && { type: deadline.type, dueAt: deadline.dueAt.toISOString() },
  };
}

function toStatus(until: Date | null): DemoStatus {
  const enabled = until !== null && until > new Date();
  return { enabled, until: enabled ? until.toISOString() : null };
}

function conflict(message: string) {
  return new BusinessException(SysError.CONFLICT, message, HttpStatus.CONFLICT);
}

function notFound() {
  return new BusinessException(
    SysError.NOT_FOUND,
    'Không tìm thấy đơn hàng.',
    HttpStatus.NOT_FOUND,
  );
}
