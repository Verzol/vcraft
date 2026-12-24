import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  Allow,
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { DepositHandling } from '@prisma/client';
import { READY_STATES } from '../order-view';

/** States a cancel dialog may have been opened on, for ready and custom orders. */
const CANCEL_FROM_STATES = [...READY_STATES, 'PENDING_PRODUCTION', 'IN_PRODUCTION'];

export const ORDER_ACTIONS = [
  'CONFIRM',
  'REJECT',
  'START_DELIVERY',
  'MARK_DELIVERED',
  'CONFIRM_RECEIVED',
] as const;

/** `GET /orders` (UC-32 step 2, Alt-05). */
export class ListOrdersQuery {
  @ApiProperty({ enum: ['buyer', 'seller'] })
  @IsIn(['buyer', 'seller'])
  role!: 'buyer' | 'seller';

  @ApiPropertyOptional({ enum: READY_STATES })
  @IsOptional()
  @IsIn(READY_STATES)
  state?: string;

  @ApiPropertyOptional({
    description:
      'Tìm theo mã đơn, tên sản phẩm, người nhận và số điện thoại (xưởng) hoặc tên xưởng (người mua); không phân biệt dấu, tối đa 50 ký tự',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  q?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'id đơn cuối của trang trước' })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}

/**
 * `POST /orders/{id}/transitions`. Reason and the COD check are validated in the service so they
 * return ERR-UC32-02 and ERR-UC32-04 instead of the generic validation error.
 */
export class OrderTransitionDto {
  @ApiProperty({ enum: ORDER_ACTIONS })
  @IsIn(ORDER_ACTIONS)
  action!: (typeof ORDER_ACTIONS)[number];

  @ApiPropertyOptional({
    enum: READY_STATES,
    description: 'Trạng thái người dùng đang thấy; khác trạng thái hiện tại thì trả ERR-UC32-01',
  })
  @IsOptional()
  @IsIn(READY_STATES)
  fromState?: string;

  @ApiPropertyOptional({ description: 'Lý do từ chối, 10–500 ký tự (REJECT)' })
  @IsOptional()
  @Allow()
  reason?: unknown;

  @ApiPropertyOptional({ description: 'Đơn COD: đã thu đủ tiền (MARK_DELIVERED)' })
  @IsOptional()
  @Allow()
  cashCollected?: unknown;
}

/** One line of a workshop cancel: how many go back on sale (UC-33 Alt-01, BR-3). */
export class CancelLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  lineId!: string;

  @ApiProperty({ description: 'Số lượng trả về hàng còn bán, số nguyên từ 0 đến số lượng đặt' })
  @Allow()
  restockQty!: unknown;
}

/**
 * `POST /orders/{id}/cancel` (UC-33 Main Flow, Alt-01 to Alt-03, Alt-07). Reason and quantities are checked in
 * the service so they return ERR-UC33-03 and ERR-UC33-07 instead of the generic validation error.
 */
export class CancelOrderDto {
  @ApiPropertyOptional({
    enum: CANCEL_FROM_STATES,
    description: 'Trạng thái người dùng đang thấy; khác trạng thái hiện tại thì trả ERR-UC33-02',
  })
  @IsOptional()
  @IsIn(CANCEL_FROM_STATES)
  fromState?: string;

  @ApiPropertyOptional({
    description: 'Lý do hủy, 10–500 ký tự; bắt buộc với xưởng, không bắt buộc với người mua',
  })
  @IsOptional()
  @Allow()
  reason?: unknown;

  @ApiPropertyOptional({
    type: [CancelLineDto],
    description: 'Chỉ khi xưởng hủy đơn Đang chuẩn bị; món không gửi được trả về đủ',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CancelLineDto)
  lines?: CancelLineDto[];
}

/** `POST /orders/{id}/cancel-requests` (UC-33 Alt-04); the reason is checked in the service. */
export class CancelRequestDto {
  @ApiProperty({ description: 'Lý do muốn hủy, 10–500 ký tự' })
  @Allow()
  reason!: unknown;
}

/** `POST /orders/{id}/cancel-requests/{reqId}/resolve` (UC-33 Alt-05, Alt-06). */
export class ResolveCancelRequestDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional({
    enum: DepositHandling,
    description: 'Khi đồng ý hủy đơn đã đặt cọc; mặc định KEEP (giữ cọc)',
  })
  @IsOptional()
  @IsIn(Object.values(DepositHandling))
  depositHandling?: DepositHandling;

  @ApiPropertyOptional({ description: 'Lý do từ chối, 10–500 ký tự (REJECT)' })
  @IsOptional()
  @Allow()
  reason?: unknown;
}
