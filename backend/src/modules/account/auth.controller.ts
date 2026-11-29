import { Controller, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { SessionService } from '../../common/auth/session.service';
import {
  AuthenticatedUser,
  CurrentUser,
  OptionalAuth,
} from '../../common/decorators/auth.decorators';

/**
 * /auth/* — UC-03, UC-04. Only logout exists so far; register, login and Google sign-in
 * are added here by the UC-03/04 owner (Giang Tuấn Minh).
 */
@ApiTags('Account')
@Controller('auth')
export class AuthController {
  constructor(private readonly sessions: SessionService) {}

  /**
   * Revokes the current session and clears the cookie. Optional auth so a browser holding an
   * already-expired cookie can still sign out cleanly.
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
