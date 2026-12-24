import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export const SHOP_DELIVERY_METHODS = ['PICKUP', 'SHOP_DELIVERY', 'GHN'] as const;
export type ShopDeliveryMethod = (typeof SHOP_DELIVERY_METHODS)[number];

/**
 * DTOs check types only. Business limits (lengths, counts, phone format, fee range) are checked in
 * SellerShopService so every invalid field comes back at once as ERR-UC07-01 / ERR-UC07-02
 * (UC-07 Alt-01, Alt-02) instead of the generic ERR-SYS-07. Array caps here only stop abuse.
 */
export class CertificateInputDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Bỏ trống khi thêm chứng nhận mới' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ example: 'OCOP 3 sao 2024', maxLength: 150 })
  @IsString()
  title!: string;

  @ApiProperty({
    type: [String],
    description: '1–3 asset id, tải lên với ownerKind=CERTIFICATE, purpose=GALLERY',
  })
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  assetIds!: string[];
}

export class DeliveryOptionInputDto {
  @ApiProperty({ enum: SHOP_DELIVERY_METHODS })
  @IsIn(SHOP_DELIVERY_METHODS)
  method!: ShopDeliveryMethod;

  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional({
    example: 30000,
    description: 'Chỉ dùng cho SHOP_DELIVERY: số nguyên VND 0–1.000.000',
  })
  @IsOptional()
  @IsInt()
  fee?: number;
}

/**
 * `PATCH /seller/shop` (UC-07 steps 2-5). Omitted fields stay unchanged; a list that is sent replaces
 * the stored list. Name and address are not here: they go through `POST /seller/shop/change-requests`
 * (BR-2).
 */
export class UpdateShopDto {
  @ApiPropertyOptional({ maxLength: 2000, nullable: true })
  @IsOptional()
  @IsString()
  story?: string | null;

  @ApiPropertyOptional({ example: 1985, nullable: true, description: 'Từ 1900 đến năm hiện tại' })
  @IsOptional()
  @IsInt()
  startedYear?: number | null;

  @ApiPropertyOptional({
    type: [String],
    example: ['0912345678'],
    description: '0–3 số di động, không trùng; tách khỏi số trong hồ sơ bán hàng (BR-10)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  publicPhones?: string[];

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Ảnh đại diện, tải lên với ownerKind=SHOP, purpose=AVATAR. null để gỡ ảnh',
  })
  @IsOptional()
  @IsUUID()
  avatarAssetId?: string | null;

  @ApiPropertyOptional({
    type: [String],
    description: '0–10 ảnh xưởng, tải lên với ownerKind=SHOP, purpose=GALLERY',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  photoAssetIds?: string[];

  @ApiPropertyOptional({ type: [CertificateInputDto], description: '0–5 chứng nhận' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CertificateInputDto)
  certificates?: CertificateInputDto[];

  @ApiPropertyOptional({ type: [DeliveryOptionInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => DeliveryOptionInputDto)
  deliveryOptions?: DeliveryOptionInputDto[];
}
