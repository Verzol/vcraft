import { Body, Controller, Get, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';
import { Response } from 'express';
import { SessionService } from '../../common/auth/session.service';
import { Public } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

class DevLoginDto {
  @ApiProperty({ example: 'admin@vcraft.vn' })
  @IsEmail()
  email!: string;
}

/**
 * DEVELOPMENT ONLY — mounted only when NODE_ENV=development and DEV_LOGIN_ENABLED=true
 * (env validation refuses DEV_LOGIN_ENABLED in production). Lets every member sign in as any
 * seeded role without a password (the real login is UC-04, `POST /auth/login`).
 */
@ApiTags('Dev (local only)')
@Public()
@Controller('dev')
export class DevController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  @Get('accounts')
  @ApiOperation({
    summary: '[DEV] Danh sách tài khoản seed để đăng nhập nhanh',
  })
  async accounts() {
    const items = await this.prisma.account.findMany({
      select: {
        email: true,
        fullName: true,
        accountType: true,
        shop: { select: { name: true, status: true } },
      },
      orderBy: [{ accountType: 'desc' }, { email: 'asc' }],
      take: 50,
    });
    return { items };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '[DEV] Đăng nhập không cần mật khẩu bằng email tài khoản seed',
  })
  async login(@Body() dto: DevLoginDto, @Res({ passthrough: true }) res: Response) {
    const account = await this.prisma.account.findFirst({
      where: { email: { equals: dto.email, mode: 'insensitive' } },
      select: { id: true, email: true, accountType: true },
    });
    if (!account) {
      throw new BusinessException(
        SysError.NOT_FOUND,
        'Không tìm thấy tài khoản.',
        HttpStatus.NOT_FOUND,
      );
    }
    const { token, session } = await this.sessions.create(account);
    this.sessions.setCookie(res, token, session.expiresAt);
    return {
      email: account.email,
      accountType: account.accountType,
      expiresAt: session.expiresAt,
      token,
    };
  }
}
