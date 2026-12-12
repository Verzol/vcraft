import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  Allow,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export const CHECKOUT_DELIVERY_METHODS = ['PICKUP', 'SHOP_DELIVERY'] as const;
export type CheckoutDeliveryMethod = (typeof CHECKOUT_DELIVERY_METHODS)[number];
export const CHECKOUT_PAYMENT_METHODS = ['COD', 'ZALOPAY'] as const;
export type CheckoutPaymentMethod = (typeof CHECKOUT_PAYMENT_METHODS)[number];

/** Max lines in one order (one workshop's selected cart items). */
export const MAX_CHECKOUT_LINES = 50;

export class CheckoutPreviewDto {
  @ApiProperty({ type: [String], description: 'Món đã chọn của một xưởng trong giỏ (UC-30 BR-4)' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_CHECKOUT_LINES)
  @IsUUID('all', { each: true })
  productIds!: string[];
}

/**
 * Recipient fields are checked in CheckoutService so each bad field returns ERR-UC31-02 with
 * `details.field` instead of the generic ERR-SYS-07.
 */
export class RecipientDto {
  @ApiProperty({ example: 'Nguyễn Văn A' })
  @Allow()
  fullName!: unknown;

  @ApiProperty({ example: '0912345678' })
  @Allow()
  phone!: unknown;

  @ApiPropertyOptional({ example: '01', description: 'Bắt buộc khi Xưởng tự giao' })
  @Allow()
  provinceCode?: unknown;

  @ApiPropertyOptional({ example: '10162', description: 'Bắt buộc khi Xưởng tự giao' })
  @Allow()
  wardCode?: unknown;

  @ApiPropertyOptional({ example: 'Số 12, ngõ 5, đường Phú Vinh' })
  @Allow()
  addressDetail?: unknown;
}

export class ExpectedPriceDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 250000 })
  @IsInt()
  @Min(0)
  price!: number;
}

export class CheckoutDto extends CheckoutPreviewDto {
  @ApiProperty({ enum: CHECKOUT_DELIVERY_METHODS })
  @IsIn(CHECKOUT_DELIVERY_METHODS)
  deliveryMethod!: CheckoutDeliveryMethod;

  @ApiProperty({ example: 35000, description: 'Phí giao Buyer đang thấy (Alt-07)' })
  @IsInt()
  @Min(0)
  shippingFee!: number;

  @ApiProperty({ type: [ExpectedPriceDto], description: 'Đơn giá Buyer đang thấy (Alt-08)' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExpectedPriceDto)
  prices!: ExpectedPriceDto[];

  @ApiProperty({ enum: CHECKOUT_PAYMENT_METHODS, default: 'COD' })
  @IsIn(CHECKOUT_PAYMENT_METHODS)
  paymentMethod!: CheckoutPaymentMethod;

  @ApiProperty({ type: RecipientDto })
  @ValidateNested()
  @Type(() => RecipientDto)
  recipient!: RecipientDto;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  note?: string;
}
