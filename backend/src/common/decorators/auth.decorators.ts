import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AccountType, AdminStatus, ApplicationStatus, PermissionGroup } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  accountType: AccountType;
  adminStatus: AdminStatus | null;
  adminGrants: PermissionGroup[];
  shopId: string | null;
  /** Latest submitted seller application (DRAFT ignored); null when none was ever sent. */
  sellerApplicationStatus: ApplicationStatus | null;
  sessionId: string;
}

export const IS_PUBLIC_KEY = 'isPublic';
export const OPTIONAL_AUTH_KEY = 'optionalAuth';
export const REQUIRE_SELLER_KEY = 'requireSeller';
export const REQUIRE_ADMIN_PERMISSIONS_KEY = 'requireAdminPermissions';
export const REQUIRE_SUPER_ADMIN_KEY = 'requireSuperAdmin';
export const REQUIRE_IDEMPOTENCY_KEY = 'requireIdempotencyKey';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);
export const RequireSeller = () => SetMetadata(REQUIRE_SELLER_KEY, true);
export const RequireSuperAdmin = () => SetMetadata(REQUIRE_SUPER_ADMIN_KEY, true);
export const RequireAdminPermissions = (...groups: PermissionGroup[]) =>
  SetMetadata(REQUIRE_ADMIN_PERMISSIONS_KEY, groups);
export const RequireIdempotencyKey = () => SetMetadata(REQUIRE_IDEMPOTENCY_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | null => {
    const request = ctx.switchToHttp().getRequest();
    return request.user ?? null;
  },
);
