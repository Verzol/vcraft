import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const NOTIFICATION_FILTERS = ['all', 'unread'] as const;
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const emptyOrNumber = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return Number(value);
};

/** Query parameters for `GET /me/notifications` (UC-29 Alt-01, BR-6). */
export class ListNotificationsQueryDto {
  @ApiPropertyOptional({
    description: 'Opaque cursor from the previous page (`nextCursor`)',
    maxLength: 200,
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 20 })
  @IsOptional()
  @Transform(emptyOrNumber)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;

  @ApiPropertyOptional({ enum: NOTIFICATION_FILTERS, default: 'all' })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(NOTIFICATION_FILTERS)
  filter?: NotificationFilter;
}
