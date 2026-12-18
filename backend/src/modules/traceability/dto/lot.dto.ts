import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { LotState } from '@prisma/client';
import { Type } from 'class-transformer';
import { Allow, IsEnum, IsIn, IsInt, IsUUID, Max, Min, ValidateIf } from 'class-validator';

export class ListLotsQueryDto {
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['true', 'false'])
  includeSources?: 'true' | 'false';

  @ApiPropertyOptional({ default: 1 })
  @ValidateIf((_, v) => v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @ValidateIf((_, v) => v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional({ enum: LotState })
  @ValidateIf((_, v) => v !== undefined)
  @IsEnum(LotState)
  state?: LotState;

  @ApiPropertyOptional({ enum: ['PRODUCT', 'CUSTOM_ORDER'] })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['PRODUCT', 'CUSTOM_ORDER'])
  source?: 'PRODUCT' | 'CUSTOM_ORDER';

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID()
  orderId?: string;
}

// Metadata is validated together in lot-rules, so create and PATCH use the
// same cross-field checks and UC-14's field-specific error response.
class LotFieldsDto {
  @ApiProperty({ minLength: 1, maxLength: 150 })
  @Allow()
  name!: string;

  @ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
  @Allow()
  quantity!: number;

  @ApiProperty({ format: 'date', example: '2026-01-31' })
  @Allow()
  startDate!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 1000 })
  @Allow()
  description?: string | null;

  @ApiPropertyOptional({ format: 'uuid', description: 'Chỉ dành cho lô của đơn đặt riêng.' })
  @Allow()
  categoryId?: string;
}

export class CreateLotDto extends LotFieldsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @Allow()
  productId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @Allow()
  orderId?: string;
}

export class UpdateLotDto extends PartialType(LotFieldsDto) {
  @ApiPropertyOptional()
  @Allow()
  listOnProduct?: boolean;
}

export class LotQrQueryDto {
  @ApiPropertyOptional({ enum: ['view', 'download', 'print'], default: 'view' })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['view', 'download', 'print'])
  action?: 'view' | 'download' | 'print';

  // Preserve the raw query value to distinguish duplicates, decimals and empty input.
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 1000,
    description: 'Required only for printing.',
  })
  @Allow()
  count?: unknown;
}

export class LotStateDto {
  @ApiProperty({ enum: LotState })
  @IsEnum(LotState)
  state!: LotState;
}
