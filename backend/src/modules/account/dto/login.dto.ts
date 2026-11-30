import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** UC-04 Data Fields. Length only; a wrong value is ERR-UC04-01, not a validation error. */
export class LoginDto {
  @ApiProperty({ example: 'buyer@vcraft.vn', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  email!: string;

  @ApiProperty({ example: 'Vcraft@2026', maxLength: 64, format: 'password' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  password!: string;
}
