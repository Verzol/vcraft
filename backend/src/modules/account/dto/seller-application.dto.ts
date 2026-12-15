import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

/**
 * UC-01 Data Fields, shared by `PUT /me/seller-applications/draft` and `POST /me/seller-applications`.
 * Only types and lengths here: required fields and formats (ERR-UC01-02/03/04) are checked in
 * SellerApplicationService on submit, so drafts may stay incomplete.
 */
export class SellerApplicationDto {
  @ApiPropertyOptional({ example: 'Xưởng mây tre Bình An', maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  shopName?: string;

  @ApiPropertyOptional({ example: 'Thôn Phú Vinh, Chương Mỹ, Hà Nội', maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  proposedAddress?: string;

  @ApiPropertyOptional({ example: 1985, nullable: true, description: 'Từ 1900 đến năm hiện tại' })
  @IsOptional()
  @IsInt()
  startedYear?: number | null;

  @ApiPropertyOptional({ example: '0912345678', maxLength: 10, description: 'Chỉ Admin xem' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  privatePhone?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  intro?: string;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Asset id ảnh minh chứng (1–5), tải lên với ownerKind=APPLICATION. Bỏ qua để giữ nguyên.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  proofAssetIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    description:
      'Asset id ảnh xưởng (0–10), tải lên với ownerKind=APPLICATION. Bỏ qua để giữ nguyên.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  photoAssetIds?: string[];
}
