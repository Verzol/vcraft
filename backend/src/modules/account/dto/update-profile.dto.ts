import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/**
 * UC-05 Main Flow: update own full name and optional phone.
 * Length and phone format checks run in ProfileService so clients receive ERR-UC05-01.
 */
export class UpdateProfileDto {
  @ApiProperty({ example: 'Nguyễn Văn Vinh', maxLength: 100 })
  @IsString()
  fullName!: string;

  @ApiPropertyOptional({
    example: '0912345678',
    maxLength: 10,
    nullable: true,
    description: 'Số di động Việt Nam 10 chữ số, để trống hoặc null để xóa.',
  })
  @IsOptional()
  @IsString()
  phone?: string | null;
}
