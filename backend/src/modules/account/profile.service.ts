import { HttpStatus, Injectable } from '@nestjs/common';
import { ApplicationStatus } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception';
import { AuthError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

/** The signed-in account as the frontend sees it (`GET /me`, `POST /auth/login`). */
@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(accountId: string) {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        accountType: true,
        adminStatus: true,
        adminGrants: { select: { permissionGroup: true } },
        shop: { select: { id: true } },
        applications: {
          where: { status: { not: ApplicationStatus.DRAFT } },
          orderBy: { revision: 'desc' },
          take: 1,
          select: { status: true },
        },
      },
    });
    if (!account) {
      throw new BusinessException(
        AuthError.SESSION_EXPIRED,
        'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    return {
      id: account.id,
      email: account.email,
      fullName: account.fullName,
      phone: account.phone,
      accountType: account.accountType,
      adminStatus: account.adminStatus,
      adminGrants: account.adminGrants.map((g) => g.permissionGroup),
      shopId: account.shop?.id ?? null,
      sellerApplicationStatus: account.applications[0]?.status ?? null,
    };
  }
}

export type AccountProfile = Awaited<ReturnType<ProfileService['getProfile']>>;
