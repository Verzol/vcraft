import { HttpStatus } from '@nestjs/common';
import type { Asset, Order, Prisma, Quote, Rfq } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import type { CustomOrderTransitionDto } from './dto/custom-orders.dto';
import { fail } from './rfq-errors';
import { quoteView, sampleAssetView } from './rfq-rules';

export function jsonObject(value: Prisma.JsonValue | undefined) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

/** Snapshot only the selected quote and buyer-visible RFQ fields, not the invitation graph. */
export function acceptedSnapshot(
  rfq: Rfq & { category: { name: string } | null },
  quote: Quote,
  shopName: string,
  assets: Pick<Asset, 'id' | 'thumbnailKey'>[],
) {
  const sample = jsonObject(rfq.sampleProductSnapshot);
  const quoted = quoteView({ ...quote, status: 'ACCEPTED' }, rfq.quantity);
  return {
    name: typeof sample?.name === 'string' ? sample.name : rfq.code,
    slug: null,
    image: typeof sample?.thumbnailUrl === 'string' ? sample.thumbnailUrl : null,
    shopName,
    rfq: {
      id: rfq.id,
      code: rfq.code,
      source: rfq.source,
      targetShopId: rfq.targetShopId,
      status: 'ACCEPTED',
      sampleProductId: rfq.sampleProductId,
      sampleProductSnapshot: rfq.sampleProductSnapshot,
      categoryId: rfq.categoryId,
      categoryName: rfq.category?.name ?? null,
      specifications: rfq.specifications,
      quantity: rfq.quantity,
      unit: rfq.unit,
      desiredDate: rfq.desiredDate?.toISOString().slice(0, 10) ?? null,
      deliveryMethod: rfq.deliveryMethod,
      deadline: rfq.deadline?.toISOString() ?? null,
      firstSentAt: rfq.firstSentAt?.toISOString() ?? null,
      createdAt: rfq.createdAt.toISOString(),
      assets: assets.map(sampleAssetView),
    },
    quote: {
      ...quoted,
      validUntil: quote.validUntil.toISOString(),
      createdAt: quote.createdAt.toISOString(),
    },
  };
}

type Progress = Pick<
  Order,
  'state' | 'deliveryMethod' | 'depositDue' | 'paymentState' | 'balanceCollectedAt'
>;

/** UC-22 BR-2 to BR-6: no backward steps, no shipping step on a pickup. */
export function assertTransition(order: Progress, dto: CustomOrderTransitionDto) {
  if (order.state === 'CANCELLED' || order.state === 'COMPLETED') fail('22-03');
  const next: Record<string, string> = {
    PENDING_PRODUCTION: 'IN_PRODUCTION',
    IN_PRODUCTION: order.deliveryMethod === 'PICKUP' ? 'DELIVERED' : 'SHIPPING',
    SHIPPING: 'DELIVERED',
    DELIVERED: 'COMPLETED',
  };
  if (next[order.state] !== dto.state) fail('22-01');
  if (
    dto.state === 'IN_PRODUCTION' &&
    order.depositDue > 0n &&
    order.paymentState !== 'DEPOSIT_PAID'
  ) {
    fail('22-02');
  }

  const invalid = [];
  if (dto.shippingNote !== undefined && dto.state !== 'SHIPPING') invalid.push('shippingNote');
  if (
    dto.state === 'DELIVERED'
      ? typeof dto.balanceCollected !== 'boolean'
      : dto.balanceCollected !== undefined
  ) {
    invalid.push('balanceCollected');
  }
  if (invalid.length) {
    throw new BusinessException(
      SysError.VALIDATION,
      'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      { errors: invalid },
    );
  }
}

/** Recording an offline receipt is distinct from confirming delivery. */
export function assertCollectable(order: Progress) {
  if (order.state === 'CANCELLED') fail('22-03');
  if (order.state !== 'DELIVERED' && order.state !== 'COMPLETED') fail('22-01');
  const expected = order.depositDue > 0n ? 'DEPOSIT_PAID' : 'UNPAID';
  if (order.balanceCollectedAt || order.paymentState !== expected) {
    fail(order.state === 'COMPLETED' ? '22-03' : '22-01');
  }
}
