import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminStatus, ApplicationStatus } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SessionService } from '../auth/session.service';
import { AuthenticatedUser, IS_PUBLIC_KEY, OPTIONAL_AUTH_KEY } from '../decorators/auth.decorators';
import { AuthError } from '../exceptions/error-codes';
import { BusinessException } from '../exceptions/business.exception';

type AuthRequest = Request & { user?: AuthenticatedUser | null };

/**
 * Global guard, deny by default: every route needs a valid session unless marked @Public()
 * (no session read) or @OptionalAuth() (session read when present, `user = null` otherwise).
 * The account, its admin grants and shop are re-read on every request so revocation and
 * permission changes take effect immediately (UC-05, UC-34).
 */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets);
    const isOptional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, targets);
    if (isPublic && !isOptional) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const anonymous = () => {
      if (isOptional) {
        request.user = null;
        return true;
      }
      throw new BusinessException(
        AuthError.SESSION_EXPIRED,
        'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        HttpStatus.UNAUTHORIZED,
      );
    };

    const token = this.extractToken(request);
    if (!token) return anonymous();

    const session = await this.prisma.session.findUnique({
      where: { tokenHash: SessionService.hashToken(token) },
      include: {
        account: {
          include: {
            adminGrants: true,
            shop: { select: { id: true } },
            applications: {
              where: { status: { not: ApplicationStatus.DRAFT } },
              orderBy: { revision: 'desc' },
              take: 1,
              select: { status: true },
            },
          },
        },
      },
    });
    const now = new Date();
    if (!session || session.revokedAt || session.expiresAt <= now) return anonymous();

    const { account } = session;
    if (account.adminStatus === AdminStatus.LOCKED) {
      throw new BusinessException(
        AuthError.ADMIN_LOCKED,
        'Tài khoản quản trị này đã bị khóa. Liên hệ Trưởng BQL để được hỗ trợ.',
        HttpStatus.FORBIDDEN,
      );
    }

    await this.sessions.touch(session, account.accountType, now);

    request.user = {
      id: account.id,
      email: account.email,
      fullName: account.fullName,
      accountType: account.accountType,
      adminStatus: account.adminStatus,
      adminGrants: account.adminGrants.map((g) => g.permissionGroup),
      shopId: account.shop?.id ?? null,
      sellerApplicationStatus: account.applications[0]?.status ?? null,
      sessionId: session.id,
    };
    return true;
  }

  private extractToken(request: Request): string | null {
    const fromCookie = request.cookies?.[this.sessions.cookieName()];
    if (typeof fromCookie === 'string' && fromCookie) return fromCookie;
    const authHeader = request.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7).trim() || null;
    return null;
  }
}
