import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AdminStatus, PermissionGroup } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** UC-34 Data Fields: business checks run in AdminAccountsService so errors carry ERR-UC34-01..02. */
export class CreateAdminDto {
  @ApiProperty({ example: 'Nguyễn Văn Minh', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  fullName!: string;

  @ApiProperty({ example: 'canbo1@phuvinh.vn', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  email!: string;

  @ApiPropertyOptional({ example: '0912345678', maxLength: 10 })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  @ApiProperty({ example: 'Admin2026', minLength: 8, maxLength: 64, format: 'password' })
  @IsString()
  @MaxLength(64)
  password!: string;

  @ApiProperty({
    enum: PermissionGroup,
    isArray: true,
    example: [PermissionGroup.MODERATION_CATALOG],
  })
  @IsArray()
  @IsString({ each: true })
  permissionGroups!: string[];

  @ApiProperty({
    example: 'Vcraft@2026',
    maxLength: 64,
    format: 'password',
    description: 'Mật khẩu hiện tại của Trưởng BQL để xác nhận',
  })
  @IsString()
  @MaxLength(64)
  actorPassword!: string;
}

export class UpdateAdminDto {
  @ApiProperty({ example: 'Nguyễn Văn Minh', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  fullName!: string;

  @ApiPropertyOptional({ example: '0912345678', maxLength: 10 })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  @ApiProperty({
    enum: PermissionGroup,
    isArray: true,
    example: [PermissionGroup.TRANSACTION_MONITORING],
  })
  @IsArray()
  @IsString({ each: true })
  permissionGroups!: string[];

  @ApiProperty({
    example: 'Vcraft@2026',
    maxLength: 64,
    format: 'password',
    description: 'Mật khẩu hiện tại của Trưởng BQL để xác nhận',
  })
  @IsString()
  @MaxLength(64)
  actorPassword!: string;
}

export class LockAdminDto {
  @ApiProperty({ enum: AdminStatus, example: AdminStatus.LOCKED })
  @IsString()
  status!: string;

  @ApiPropertyOptional({ example: 'Cán bộ chuyển công tác', maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;

  @ApiProperty({
    example: 'Vcraft@2026',
    maxLength: 64,
    format: 'password',
    description: 'Mật khẩu hiện tại của Trưởng BQL để xác nhận',
  })
  @IsString()
  @MaxLength(64)
  actorPassword!: string;
}

export class ResetAdminPasswordDto {
  @ApiProperty({ example: 'NewAdmin2026', minLength: 8, maxLength: 64, format: 'password' })
  @IsString()
  @MaxLength(64)
  password!: string;

  @ApiProperty({
    example: 'Vcraft@2026',
    maxLength: 64,
    format: 'password',
    description: 'Mật khẩu hiện tại của Trưởng BQL để xác nhận',
  })
  @IsString()
  @MaxLength(64)
  actorPassword!: string;
}

export class ListAdminsQueryDto {
  @ApiPropertyOptional({ enum: AdminStatus })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ enum: PermissionGroup })
  @IsOptional()
  @IsString()
  permissionGroup?: string;

  @ApiPropertyOptional({ description: 'Tìm theo họ tên, email hoặc số điện thoại', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
