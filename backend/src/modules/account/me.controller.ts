import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { ProfileService } from './profile.service';

/** `GET /me`: who is signed in, for every area shell. UC-05 adds PATCH /me and POST /me/password. */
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
}
