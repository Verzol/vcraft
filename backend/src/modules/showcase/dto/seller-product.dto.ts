import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { ProductKind, ProductVisibility } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PageQueryDto } from './list-shops.dto';

/** `GET /seller/products` (UC-09 BR-14). Default `limit` is 20. */
export class ListSellerProductsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 100, example: 'gio may', description: 'Tên sản phẩm' })
  @IsOptional()
  // NFC: some keyboards send decomposed accents. PostgreSQL text cannot hold NUL.
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replaceAll('\0', '').normalize('NFC').trim() : value,
  )
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: ProductVisibility })
  @IsOptional()
  @IsEnum(ProductVisibility)
  visibility?: ProductVisibility;
}

/**
 * DTOs check types only. Limits are checked in SellerProductsService so every invalid field comes back
 * at once as ERR-UC09-01 / ERR-UC09-02 (Alt-01, Alt-02) instead of the generic ERR-SYS-07.
 */
export class CreateProductDto {
  @ApiProperty({ example: 'Giỏ mây đan hoa cúc', maxLength: 150 })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ enum: ProductKind })
  @IsOptional()
  @IsEnum(ProductKind)
  kind?: ProductKind;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'Bắt buộc khi cho hiển thị' })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ maxLength: 2000, nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({ example: 250000, nullable: true, description: 'VND, chỉ loại READY' })
  @IsOptional()
  @IsNumber()
  price?: number | null;

  @ApiPropertyOptional({ example: 10, nullable: true, description: 'Chỉ loại READY' })
  @IsOptional()
  @IsNumber()
  availableQty?: number | null;

  @ApiPropertyOptional({ example: 800, nullable: true, description: 'Gram; bắt buộc khi bật GHN' })
  @IsOptional()
  @IsNumber()
  weightGram?: number | null;

  @ApiPropertyOptional({ example: 30, nullable: true, description: 'cm; bắt buộc khi bật GHN' })
  @IsOptional()
  @IsNumber()
  lengthCm?: number | null;

  @ApiPropertyOptional({ example: 20, nullable: true })
  @IsOptional()
  @IsNumber()
  widthCm?: number | null;

  @ApiPropertyOptional({ example: 15, nullable: true })
  @IsOptional()
  @IsNumber()
  heightCm?: number | null;

  @ApiPropertyOptional({
    type: [String],
    description: '0–10 ảnh theo thứ tự hiển thị, tải lên với ownerKind=PRODUCT, purpose=GALLERY',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  imageAssetIds?: string[];

  @ApiPropertyOptional({ enum: ProductVisibility, default: ProductVisibility.DRAFT })
  @IsOptional()
  @IsEnum(ProductVisibility)
  visibility?: ProductVisibility;
}

/** `PATCH /seller/products/{id}`: omitted fields stay unchanged, `null` clears a value. */
export class UpdateProductDto extends PartialType(CreateProductDto) {
  @ApiPropertyOptional({
    example: 10,
    description: 'Số lượng lúc mở form; bắt buộc khi sửa availableQty của sản phẩm READY (BR-13)',
  })
  @IsOptional()
  @IsNumber()
  expectedAvailableQty?: number;
}
