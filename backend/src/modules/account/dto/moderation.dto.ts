import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export const SHOP_CHANGE_DECISIONS = ['APPROVE', 'REJECT'] as const;
export type ShopChangeDecision = (typeof SHOP_CHANGE_DECISIONS)[number];

export class ListShopChangesQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' })
  @IsOptional()
  @IsIn(['PENDING', 'APPROVED', 'REJECTED'])
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

/** UC-02 Alt-05. The 10-500 character reason rule runs in the service (ERR-UC02-01). */
export class ShopChangeDecisionDto {
  @ApiProperty({ enum: SHOP_CHANGE_DECISIONS })
  @IsIn(SHOP_CHANGE_DECISIONS)
  decision!: ShopChangeDecision;

  @ApiPropertyOptional({ maxLength: 500, description: 'Bắt buộc 10–500 ký tự khi Từ chối' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class ListCertificatesQueryDto {
  @ApiPropertyOptional({ enum: ['SELF_PROVIDED', 'VERIFIED'], default: 'SELF_PROVIDED' })
  @IsOptional()
  @IsIn(['SELF_PROVIDED', 'VERIFIED'])
  verification?: 'SELF_PROVIDED' | 'VERIFIED';
}

/** UC-02 Alt-06: the version the admin saw; a newer one means the workshop changed it (AC-12). */
export class VerifyCertificateDto {
  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;
}
