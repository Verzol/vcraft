import { Body, Controller, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { SessionService } from '../../common/auth/session.service';
import {
  AuthenticatedUser,
  CurrentUser,
  OptionalAuth,
  Public,
} from '../../common/decorators/auth.decorators';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { ProfileService } from './profile.service';

/** /auth/* — UC-04 login and logout. Register (UC-03) and Google sign-in (Alt-03) come later. */
@ApiTags('Account')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly profiles: ProfileService,
    private readonly sessions: SessionService,
  ) {}

  /** UC-04 main flow. Sets the session cookie and returns the same profile as `GET /me`. */
  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập bằng email và mật khẩu' })
  @ApiOkResponse({ description: 'Hồ sơ tài khoản, giống GET /me' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { accountId, token, session } = await this.auth.login(dto.email, dto.password);
    this.sessions.setCookie(res, token, session.expiresAt);
    return this.profiles.getProfile(accountId);
  }

  /**
   * UC-04 Alt-09. Optional auth so a browser holding an already-expired cookie can still sign
   * out cleanly.
   */
  @Post('logout')
  @OptionalAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đăng xuất, thu hồi phiên hiện tại' })
  @ApiNoContentResponse()
  async logout(
    @CurrentUser() user: AuthenticatedUser | null,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    if (user) await this.sessions.revoke(user.sessionId);
    this.sessions.clearCookie(res);
  }
}
