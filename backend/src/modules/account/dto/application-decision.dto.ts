import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const APPLICATION_DECISIONS = ['APPROVE', 'REQUEST_REVISION', 'REJECT'] as const;
export type ApplicationDecision = (typeof APPLICATION_DECISIONS)[number];

/**
 * UC-02 step 4, Alt-01, Alt-02. The 10-500 character reason rule runs in the service so the client
 * receives ERR-UC02-01 instead of the generic ERR-SYS-07.
 */
export class ApplicationDecisionDto {
  @ApiProperty({ enum: APPLICATION_DECISIONS, example: 'REQUEST_REVISION' })
  @IsIn(APPLICATION_DECISIONS)
  decision!: ApplicationDecision;

  @ApiPropertyOptional({
    example: 'Ảnh giấy xác nhận bị mờ, chưa đọc được tên thôn.',
    maxLength: 500,
    description: 'Bắt buộc 10–500 ký tự khi Yêu cầu chỉnh sửa hoặc Từ chối hẳn',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class ListApplicationsQueryDto {
  @ApiPropertyOptional({
    enum: ['PENDING', 'NEEDS_REVISION', 'APPROVED', 'REJECTED'],
    default: 'PENDING',
  })
  @IsOptional()
  @IsIn(['PENDING', 'NEEDS_REVISION', 'APPROVED', 'REJECTED'])
  status?: 'PENDING' | 'NEEDS_REVISION' | 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
