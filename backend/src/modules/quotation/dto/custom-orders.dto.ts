import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotContains,
  ValidateIf,
} from 'class-validator';

const transitions = ['IN_PRODUCTION', 'SHIPPING', 'DELIVERED', 'COMPLETED'] as const;
const tabs = ['ALL', 'PENDING_PRODUCTION', ...transitions, 'CANCELLED'] as const;

export class AcceptQuoteDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  quoteId!: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  revision!: number;
}

export class CustomOrdersQuery {
  @ApiProperty({ enum: ['buyer', 'seller'] })
  @IsIn(['buyer', 'seller'])
  role!: 'buyer' | 'seller';

  @ApiPropertyOptional({ enum: tabs })
  @IsOptional()
  @IsIn(tabs)
  tab?: (typeof tabs)[number];

  @ApiPropertyOptional({ maxLength: 20 })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @NotContains('\0')
  q?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(214748364)
  page?: number;
}

export class CustomOrderTransitionDto {
  @ApiProperty({ enum: transitions })
  @IsIn(transitions)
  state!: (typeof transitions)[number];

  @ApiPropertyOptional({ maxLength: 200, description: 'Chỉ khi chuyển sang Đang giao' })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  @NotContains('\0')
  shippingNote?: string;

  @ApiPropertyOptional({ description: 'Bắt buộc khi chuyển sang Đã giao' })
  @ValidateIf(
    (dto: CustomOrderTransitionDto, value) => dto.state === 'DELIVERED' || value !== undefined,
  )
  @IsBoolean()
  balanceCollected?: boolean;
}
