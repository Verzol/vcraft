import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ProfileService } from './profile.service';

/** `GET /me`, `PATCH /me`, `POST /me/password` (UC-04, UC-05): signed-in account profile & password. */
@ApiTags('Account')
@ApiCookieAuth()
@Controller('me')
export class MeController {
  constructor(private readonly profiles: ProfileService) {}

  @Get()
  @ApiOperation({ summary: 'Thông tin tài khoản đang đăng nhập' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.profiles.getProfile(user.id);
  }

  @Patch()
  @ApiOperation({ summary: 'Cập nhật họ tên và số điện thoại tài khoản (UC-05)' })
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return this.profiles.updateProfile(user.id, dto);
  }

  @Post('password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đổi mật khẩu và kết thúc các phiên đăng nhập khác (UC-05)' })
  changePassword(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangePasswordDto) {
    return this.profiles.changePassword(user.id, user.sessionId, dto);
  }
}
