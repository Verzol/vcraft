import { DeclineReason, RfqSource } from '@prisma/client';
import type { Asset, DeliveryMethod, Quote, Rfq, Invitation } from '@prisma/client';
import { isUUID } from 'class-validator';
import type { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import type { DeclineDto, SaveRfqDto, SubmitQuoteDto } from './dto/rfq.dto';
import { deliveryAddress } from './rfq-address';
import { fail, invalid, RfqErrorCode } from './rfq-errors';

export const DAY = 86_400_000;
const VN_OFFSET = 7 * 3_600_000;

export function requireBuyer(user: AuthenticatedUser, code: RfqErrorCode) {
  if (user.accountType !== 'BUYER' && user.accountType !== 'ARTISAN') fail(code);
  return user.id;
}

export function requireShop(user: AuthenticatedUser, code: RfqErrorCode) {
  if (user.accountType !== 'ARTISAN' || !user.shopId) fail(code);
  return user.shopId;
}

// Vietnam observes UTC+7 all year. Keep date-only values out of the server's local time zone.
export function vnDay(date: Date) {
  return new Date(date.getTime() + VN_OFFSET).toISOString().slice(0, 10);
}

export function formatDate(date: Date) {
  return vnDay(date).split('-').reverse().join('/');
}

function calendarDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    ? parsed
    : null;
}

export function deadlineFor(value: unknown, now: Date, maxDays: 30 | 90, draft = false) {
  const date = calendarDate(value);
  const today = Date.parse(vnDay(now));
  if (!date || (!draft && (date.getTime() <= today || date.getTime() > today + maxDays * DAY))) {
    if (maxDays === 90) invalid('19-01', 'validUntil');
    invalid('18-03', 'deadline');
  }
  return new Date(date.getTime() + DAY - VN_OFFSET - 1);
}

function integer(value: unknown, min: number, max: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function validText(value: unknown, max: number, required = false) {
  if (value == null) return !required;
  return (
    typeof value === 'string' &&
    !value.includes('\0') &&
    Array.from(value).length <= max &&
    (!required || !!value.trim())
  );
}

export function requestValues(dto: SaveRfqDto, previous: Rfq | null, now: Date) {
  const sending = dto.status === 'SENT';
  const source = dto.source === undefined ? previous?.source : dto.source;
  if (!source || !Object.values(RfqSource).includes(source)) invalid('18-01', 'source');
  const sameSource = previous?.source === source;
  const sampleProductId =
    source === 'FROM_PRODUCT'
      ? ((dto.sampleProductId === undefined && sameSource
          ? previous.sampleProductId
          : dto.sampleProductId) ?? null)
      : null;
  const targetShopId =
    source === 'DIRECT_SHOP'
      ? ((dto.targetShopId === undefined && sameSource
          ? previous.targetShopId
          : dto.targetShopId) ?? null)
      : null;
  const categoryId =
    source === 'BROADCAST_CATEGORY'
      ? ((dto.categoryId === undefined && sameSource ? previous.categoryId : dto.categoryId) ??
        null)
      : null;
  const specifications =
    dto.specifications === undefined ? (previous?.specifications ?? '') : dto.specifications;
  const unit = dto.unit === undefined ? (previous?.unit ?? '') : dto.unit;
  const quantity =
    dto.quantity === undefined ? (previous?.quantity ?? (sending ? undefined : 1)) : dto.quantity;
  const method =
    dto.deliveryMethod === undefined
      ? (previous?.deliveryMethod ?? (sending ? undefined : 'PICKUP'))
      : dto.deliveryMethod;
  const desiredDate =
    dto.desiredDate === undefined
      ? (previous?.desiredDate ?? null)
      : dto.desiredDate == null
        ? null
        : calendarDate(dto.desiredDate);
  const errors: string[] = [];
  if (dto.status !== undefined && !sending && dto.status !== 'DRAFT') errors.push('status');
  if (dto.confirmBroadcast !== undefined && typeof dto.confirmBroadcast !== 'boolean')
    errors.push('confirmBroadcast');
  if (
    (sampleProductId != null && !isUUID(sampleProductId)) ||
    (sending && source === 'FROM_PRODUCT' && !sampleProductId)
  )
    errors.push('sampleProductId');
  if (
    (targetShopId != null && !isUUID(targetShopId)) ||
    (sending && source === 'DIRECT_SHOP' && !targetShopId)
  )
    errors.push('targetShopId');
  if (
    (categoryId != null && !isUUID(categoryId)) ||
    (sending && source === 'BROADCAST_CATEGORY' && !categoryId)
  )
    errors.push('categoryId');
  if (specifications == null || !validText(specifications, 2000, sending))
    errors.push('specifications');
  if (unit == null || !validText(unit, 30, sending)) errors.push('unit');
  if (!integer(quantity, 1, 1_000_000)) errors.push('quantity');
  if (method !== 'PICKUP' && method !== 'SHOP_DELIVERY') errors.push('deliveryMethod');
  const recipientSnapshot =
    method === 'SHOP_DELIVERY'
      ? deliveryAddress(
          dto.recipientSnapshot === undefined ? previous?.recipientSnapshot : dto.recipientSnapshot,
          sending,
          errors,
        )
      : null;
  if (
    (dto.desiredDate != null && !desiredDate) ||
    (desiredDate && sending && desiredDate.getTime() < Date.parse(vnDay(now)))
  )
    errors.push('desiredDate');
  if (errors.length || quantity === undefined) invalid('18-01', ...errors);
  const ids = dto.sampleAssetIds;
  if (
    ids !== undefined &&
    (!Array.isArray(ids) ||
      ids.length > 5 ||
      ids.some((id) => !isUUID(id)) ||
      new Set(ids).size !== ids.length)
  ) {
    invalid('18-02', 'sampleAssetIds');
  }
  const day =
    dto.deadline === undefined && previous?.deadline ? vnDay(previous.deadline) : dto.deadline;
  const deadline =
    day == null && !sending
      ? null
      : deadlineFor(
          day ??
            (source === 'BROADCAST_CATEGORY' ? null : vnDay(new Date(now.getTime() + 3 * DAY))),
          now,
          30,
          !sending,
        );
  return {
    source,
    targetShopId,
    sampleProductId,
    categoryId,
    specifications: specifications.trim(),
    quantity,
    unit: unit.trim(),
    deliveryMethod: method === 'SHOP_DELIVERY' ? ('SHOP_DELIVERY' as const) : ('PICKUP' as const),
    recipientSnapshot,
    desiredDate,
    deadline,
  };
}

export function quoteValues(dto: SubmitQuoteDto, method: DeliveryMethod, now: Date) {
  const errors: string[] = [];
  if (dto.revision !== undefined && !integer(dto.revision, 1, 2147483646)) errors.push('revision');
  if (!integer(dto.unitPrice, 1000, 1_000_000_000)) errors.push('unitPrice');
  if (!integer(dto.shippingFee, 0, 50_000_000) || (method === 'PICKUP' && dto.shippingFee !== 0))
    errors.push('shippingFee');
  if (!integer(dto.leadTime, 1, 365)) errors.push('leadTime');
  if (![0, 30, 50].includes(dto.depositPercent)) errors.push('depositPercent');
  const depositDeadlineDays =
    dto.depositPercent === 0
      ? null
      : dto.depositDeadlineDays === undefined
        ? 3
        : dto.depositDeadlineDays;
  if (dto.depositPercent !== 0 && !integer(depositDeadlineDays, 1, 14))
    errors.push('depositDeadlineDays');
  if (!validText(dto.terms, 500)) errors.push('terms');
  if (errors.length) invalid('19-01', ...errors);
  return {
    unitPrice: BigInt(dto.unitPrice),
    shippingFee: BigInt(dto.shippingFee),
    leadTime: dto.leadTime,
    depositPercent: dto.depositPercent,
    depositDeadlineDays,
    validUntil: deadlineFor(dto.validUntil, now, 90),
    terms: dto.terms?.trim() || null,
  };
}

export function declineValues(dto: DeclineDto) {
  if (!Object.values(DeclineReason).includes(dto.declineReason)) invalid('19-01', 'declineReason');
  if (!validText(dto.declineNote, 300, dto.declineReason === 'OTHER'))
    invalid('19-01', 'declineNote');
  return { declineReason: dto.declineReason, declineNote: dto.declineNote?.trim() || null };
}

export function receiving(rfq: Rfq, now: Date) {
  return (
    (rfq.status === 'SENT' || rfq.status === 'RECEIVING_QUOTES') &&
    !!rfq.deadline &&
    rfq.deadline > now
  );
}

export function updateOpen(invitation: Invitation, now: Date) {
  return (
    invitation.updateRequestStatus === 'PENDING' &&
    !!invitation.updateDeadline &&
    invitation.updateDeadline > now
  );
}

/** BR-4: the deposit in whole VND, half a VND rounded up. */
export function depositOf(amount: bigint, percent: number) {
  return (amount * BigInt(percent) + 50n) / 100n;
}

export function quoteView(quote: Quote, quantity: number) {
  const amount = quote.unitPrice * BigInt(quantity) + quote.shippingFee;
  const depositDue = depositOf(amount, quote.depositPercent);
  return {
    id: quote.id,
    revision: quote.revision,
    unitPrice: Number(quote.unitPrice),
    shippingFee: Number(quote.shippingFee),
    leadTime: quote.leadTime,
    depositPercent: quote.depositPercent,
    depositDeadlineDays: quote.depositDeadlineDays,
    validUntil: quote.validUntil,
    terms: quote.terms,
    status: quote.status,
    createdAt: quote.createdAt,
    amount: Number(amount),
    depositDue: Number(depositDue),
  };
}

export function sampleAssetView(asset: Pick<Asset, 'id' | 'thumbnailKey'>) {
  const url = `/api/v1/assets/${asset.id}/content`;
  return { id: asset.id, url, thumbnailUrl: asset.thumbnailKey ? `${url}?variant=thumb` : null };
}
