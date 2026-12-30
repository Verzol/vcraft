import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

/** Shared by the shop list and a shop's products (UC-08 BR-12, BR-13). */
export class PageQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page?: number;

  @ApiPropertyOptional({ default: 12, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

/** `GET /shops` (UC-08 Data Fields). */
export class ListShopsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 100, example: 'binh an', description: 'Tên xưởng (BR-8)' })
  @IsOptional()
  // NFC: some keyboards send decomposed accents. PostgreSQL text cannot hold NUL.
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replaceAll('\0', '').normalize('NFC').trim() : value,
  )
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Có sản phẩm Hiển thị thuộc phân loại' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ enum: ['true', 'false'], description: 'true: chỉ xưởng đang đón khách' })
  @IsOptional()
  @IsIn(['true', 'false'])
  visiting?: 'true' | 'false';
}
