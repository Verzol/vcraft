import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountType, PermissionGroup } from '@prisma/client';
import { hasAdminPermission, isActiveAdmin } from '../auth/permissions';
import {
  AuthenticatedUser,
  REQUIRE_ADMIN_PERMISSIONS_KEY,
  REQUIRE_SELLER_KEY,
  REQUIRE_SUPER_ADMIN_KEY,
} from '../decorators/auth.decorators';
import { AuthError } from '../exceptions/error-codes';
import { BusinessException } from '../exceptions/business.exception';

/**
 * Role checks declared with @RequireSeller(), @RequireSuperAdmin(), @RequireAdminPermissions(...).
 * Runs after SessionAuthGuard, which has already loaded `request.user` fresh from the database
 * on this request (permissions are never trusted from a token).
 */
@Injectable()
export class RbacGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const requireSeller = this.reflector.getAllAndOverride<boolean>(REQUIRE_SELLER_KEY, targets);
    const requireSuperAdmin = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_SUPER_ADMIN_KEY,
      targets,
    );
    const requiredAdminPerms = this.reflector.getAllAndOverride<PermissionGroup[]>(
      REQUIRE_ADMIN_PERMISSIONS_KEY,
      targets,
    );

    if (!requireSeller && !requireSuperAdmin && !requiredAdminPerms?.length) {
      return true;
    }

    const user = context.switchToHttp().getRequest<{ user?: AuthenticatedUser | null }>().user;
    if (!user) {
      throw new BusinessException(
        AuthError.SESSION_EXPIRED,
        'Vui lòng đăng nhập để thực hiện thao tác này.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (requireSeller && (user.accountType !== AccountType.ARTISAN || !user.shopId)) {
      // UC-04 Alt-05: an application was sent but is not approved yet.
      if (user.sellerApplicationStatus && user.sellerApplicationStatus !== 'APPROVED') {
        throw new BusinessException(
          AuthError.APPLICATION_NOT_APPROVED,
          'Kênh người bán chỉ mở sau khi hồ sơ bán hàng được duyệt.',
          HttpStatus.FORBIDDEN,
        );
      }
      throw new BusinessException(
        AuthError.NOT_A_SELLER,
        'Tài khoản của bạn chưa có quyền bán hàng. Đăng ký bán hàng để bắt đầu.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (requireSuperAdmin || requiredAdminPerms?.length) {
      if (!isActiveAdmin(user)) {
        throw new BusinessException(
          AuthError.NOT_AN_ADMIN,
          'Bạn không có quyền truy cập trang này.',
          HttpStatus.FORBIDDEN,
        );
      }
      const allowed = requireSuperAdmin
        ? user.accountType === AccountType.SUPER_ADMIN
        : requiredAdminPerms.some((perm) => hasAdminPermission(user, perm));
      if (!allowed) {
        throw new BusinessException(
          AuthError.ADMIN_PERMISSION_MISSING,
          'Bạn không có quyền thực hiện chức năng quản trị này.',
          HttpStatus.FORBIDDEN,
        );
      }
    }

    return true;
  }
}
