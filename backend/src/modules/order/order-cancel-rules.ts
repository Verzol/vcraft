import { HttpStatus } from '@nestjs/common';
import {
  CancelRequestState,
  DepositHandling,
  OrderKind,
  PaymentState,
  Prisma,
  RefundState,
} from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { READY_STATE_LABEL } from './order-view';

export const CancelError = {
  NOT_CANCELLABLE: 'ERR-UC33-01',
  STATE_CHANGED: 'ERR-UC33-02',
  INVALID_REASON: 'ERR-UC33-03',
  REQUEST_PENDING: 'ERR-UC33-04',
  NOT_ALLOWED: 'ERR-UC33-05',
  INVALID_RESTOCK: 'ERR-UC33-07',
} as const;

const REASON_MIN = 10;
export const REASON_MAX = 500;

const STATE_LABEL: Record<string, string> = {
  ...READY_STATE_LABEL,
  PENDING_PRODUCTION: 'Chờ sản xuất',
  IN_PRODUCTION: 'Đang sản xuất',
};

export type CancelRole = 'buyer' | 'seller';

/** Buyer or workshop of the order; anyone else, Admin included, gets ERR-UC33-05 (Alt-17). */
export async function cancelAccess(
  prisma: PrismaService,
  user: AuthenticatedUser,
  orderId: string,
): Promise<{ role: CancelRole; state: string; kind: OrderKind }> {
  const admin = user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN';
  const order = admin
    ? null
    : await prisma.order.findFirst({
        where: {
          id: orderId,
          OR: [{ buyerId: user.id }, ...(user.shopId ? [{ shopId: user.shopId }] : [])],
        },
        select: { buyerId: true, state: true, kind: true },
      });
  if (!order) throw notAllowed();
  return {
    role: order.buyerId === user.id ? 'buyer' : 'seller',
    state: order.state,
    kind: order.kind,
  };
}

/** 404 like UC-32: the answer must not tell whether the order exists. */
export function notAllowed() {
  return new BusinessException(
    CancelError.NOT_ALLOWED,
    'Bạn không có quyền hủy đơn hàng này.',
    HttpStatus.NOT_FOUND,
  );
}

/** Alt-14: the page showed an older state of the order or of its cancel request. */
export function stateChanged(state: string) {
  return new BusinessException(
    CancelError.STATE_CHANGED,
    'Đơn hàng vừa được cập nhật. Vui lòng xem lại trạng thái mới.',
    HttpStatus.CONFLICT,
    { state },
  );
}

export function notCancellable(state: string) {
  return new BusinessException(
    CancelError.NOT_CANCELLABLE,
    `Đơn hàng đang ở trạng thái ${STATE_LABEL[state] ?? state} nên không thể hủy.`,
    HttpStatus.CONFLICT,
    { state },
  );
}

/** BR-7: 10–500 characters when given; `required` says whether it may be left out. */
export function validReason(value: unknown, required: true): string;
export function validReason(value: unknown, required: boolean): string | null;
export function validReason(value: unknown, required: boolean): string | null {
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

/** The reason inside a notification sentence, without its own full stop. */
export const inSentence = (reason: string) => reason.replace(/[.!?]+$/, '');

/** BR-2: both sides before production starts, only the workshop while it produces. */
export function canCancelCustom(order: { state: string }, role: CancelRole): boolean {
  return (
    order.state === 'PENDING_PRODUCTION' || (order.state === 'IN_PRODUCTION' && role === 'seller')
  );
}

/** Alt-07, Alt-12: a pending request ends when the order ships, is handed over or is cancelled. */
export async function closeCancelRequests(tx: Prisma.TransactionClient, orderId: string) {
  await tx.cancelRequest.updateMany({
    where: { orderId, state: CancelRequestState.PENDING_SHOP },
    data: { state: CancelRequestState.AUTO_CLOSED, resolvedAt: new Date() },
  });
}

/** What a custom order page needs to show its cancel buttons, request and refund. */
export const customCancelSelect = {
  cancelRequests: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      id: true,
      state: true,
      reason: true,
      depositHandling: true,
      decisionReason: true,
      createdAt: true,
    },
  },
  paymentAttempts: {
    select: { refunds: { select: { state: true, amount: true, createdAt: true } } },
  },
} satisfies Prisma.OrderSelect;

interface CustomCancelSource {
  state: string;
  paymentState: PaymentState;
  cancelRequests: {
    id: string;
    state: CancelRequestState;
    reason: string;
    depositHandling: DepositHandling | null;
    decisionReason: string | null;
    createdAt: Date;
  }[];
  paymentAttempts: { refunds: { state: RefundState; amount: bigint; createdAt: Date }[] }[];
}

export function customCancelView(order: CustomCancelSource, role: CancelRole) {
  const request = order.cancelRequests[0] ?? null;
  // A second deposit of a live order may have gone back; only a cancelled order shows its refund.
  const refund =
    order.state === 'CANCELLED'
      ? order.paymentAttempts
          .flatMap((a) => a.refunds)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]
      : undefined;
  return {
    canCancel: canCancelCustom(order, role),
    canRequestCancel:
      role === 'buyer' && order.state === 'IN_PRODUCTION' && request?.state !== 'PENDING_SHOP',
    cancelRequest: request,
    refund: refund ? { state: refund.state, amount: Number(refund.amount) } : null,
  };
}
