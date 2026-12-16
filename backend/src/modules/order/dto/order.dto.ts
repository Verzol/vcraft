import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Allow, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { READY_STATES } from '../order-view';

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
