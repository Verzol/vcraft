import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import {
  ASSET_OWNER_KINDS,
  ASSET_PURPOSES,
  AssetOwnerKind,
  AssetPurpose,
} from '../asset.constants';

export class UploadAssetDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'Image (JPEG/PNG/WebP) or document (PDF/DOC/DOCX/XLS/XLSX), max 10 MB',
  })
  // Documented for Swagger only; Multer moves the file to request.file. @IsOptional keeps the
  // whitelist from rejecting the (undefined) class field.
  @IsOptional()
  file?: unknown;

  @ApiProperty({ enum: ASSET_OWNER_KINDS })
  @IsIn(ASSET_OWNER_KINDS)
  ownerKind!: AssetOwnerKind;

  @ApiProperty({ enum: ASSET_PURPOSES })
  @IsIn(ASSET_PURPOSES)
  purpose!: AssetPurpose;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Omit for a file not attached yet (e.g. an unsaved draft); only the uploader can read it until then',
  })
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 100, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  position?: number;
}
