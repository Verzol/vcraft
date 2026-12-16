import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CategoryStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { Allow, IsEnum, IsInt, Max, Min, ValidateIf } from 'class-validator';

export class ListCategoriesQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @ValidateIf((_, value) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @ValidateIf((_, value) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

// Name validation lives in the service so missing, blank and overlong names all use ERR-UC12-01.
export class CreateCategoryDto {
  @ApiProperty({ example: 'Giỏ và làn', minLength: 1, maxLength: 100 })
  @Allow()
  name!: string;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional({ example: 'Giỏ và làn', minLength: 1, maxLength: 100 })
  @Allow()
  name?: string;

  @ApiPropertyOptional({ enum: CategoryStatus })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(CategoryStatus)
  status?: CategoryStatus;

  @ApiPropertyOptional({ type: 'integer', format: 'int32' })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(-2147483648)
  @Max(2147483647)
  sortOrder?: number;
}
