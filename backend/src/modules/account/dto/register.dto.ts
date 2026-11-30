import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsString, MaxLength } from 'class-validator';

/**
 * UC-03 Data Fields. Only types and lengths here: the business checks (ERR-UC03-02..05) run in
 * AuthService so the client gets the use-case code, not the generic ERR-SYS-07.
 */
export class RegisterDto {
  @ApiProperty({ example: 'Trần Thị Lan', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  fullName!: string;

  @ApiProperty({ example: 'lan.tran@gmail.com', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  email!: string;

  @ApiProperty({ example: 'Vcraft2026', minLength: 8, maxLength: 64, format: 'password' })
  @IsString()
  @MaxLength(64)
  password!: string;

  @ApiProperty({ example: 'Vcraft2026', maxLength: 64, format: 'password' })
  @IsString()
  @MaxLength(64)
  confirmPassword!: string;

  @ApiProperty({ example: true, description: 'Đồng ý Điều khoản sử dụng' })
  @IsBoolean()
  acceptTerms!: boolean;
}
