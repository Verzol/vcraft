import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class SetDemoModeDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}
