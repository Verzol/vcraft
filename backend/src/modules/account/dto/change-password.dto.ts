import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

/**
 * UC-05 Alt-01: change own password and revoke all other active sessions.
 * Password rules run in ProfileService so clients receive ERR-UC05-02 / ERR-UC05-03.
 */
export class ChangePasswordDto {
  @ApiProperty({ format: 'password', description: 'Mật khẩu hiện tại của tài khoản' })
  @IsString()
  currentPassword!: string;

  @ApiProperty({
    minLength: 8,
    maxLength: 64,
    format: 'password',
    description: 'Mật khẩu mới từ 8 đến 64 ký tự, gồm cả chữ và số',
  })
  @IsString()
  newPassword!: string;

  @ApiProperty({ format: 'password', description: 'Nhập lại mật khẩu mới' })
  @IsString()
  confirmPassword!: string;
}
