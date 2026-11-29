import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { AuthError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

/**
 * Minimal `GET /me` so every area shell (storefront, seller, admin) can show who is signed in
 * from day one. UC-05 extends this controller with PATCH /me and POST /me/password.
 */
@ApiTags('Account')
@ApiCookieAuth()
@Controller('me')
export class MeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Thông tin tài khoản đang đăng nhập' })
  async me(@CurrentUser() user: AuthenticatedUser) {
    const account = await this.prisma.account.findUnique({
      where: { id: user.id },
      select: { phone: true },
    });
    if (!account) {
      throw new BusinessException(
        AuthError.SESSION_EXPIRED,
        'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: account.phone,
      accountType: user.accountType,
      adminStatus: user.adminStatus,
      adminGrants: user.adminGrants,
      shopId: user.shopId,
    };
  }
}
