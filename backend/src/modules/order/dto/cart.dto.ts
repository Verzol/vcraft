import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Allow, ArrayMaxSize, IsArray, IsOptional, IsUUID, ValidateNested } from 'class-validator';

/** Max lines accepted from a browser cart (preview and merge). */
export const MAX_CART_LINES = 200;

/**
 * Quantities are checked in CartService so a bad value returns ERR-UC30-02 (UC-30 Alt-03)
 * instead of the generic ERR-SYS-07.
 */
export class AddCartItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ default: 1, description: 'Số lượng cộng thêm, mặc định 1' })
  @IsOptional()
  @Allow()
  quantity?: unknown;
}

export class SetCartQuantityDto {
  @ApiProperty({ example: 2 })
  @Allow()
  quantity!: unknown;
}

export class GuestCartLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 1 })
  @Allow()
  quantity!: unknown;
}

/** Browser cart sent by a guest (preview) or by a buyer who just signed in (merge). */
export class GuestCartDto {
  @ApiProperty({ type: [GuestCartLineDto] })
  @IsArray()
  @ArrayMaxSize(MAX_CART_LINES)
  @ValidateNested({ each: true })
  @Type(() => GuestCartLineDto)
  items!: GuestCartLineDto[];
}
