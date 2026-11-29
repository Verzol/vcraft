import { AccountType, AdminStatus, PermissionGroup } from '@prisma/client';
import { AuthenticatedUser } from '../decorators/auth.decorators';

/** Shared permission checks so guards, policies and services agree on what "admin" means. */
export function isActiveAdmin(user: AuthenticatedUser): boolean {
  return (
    (user.accountType === AccountType.ADMIN || user.accountType === AccountType.SUPER_ADMIN) &&
    user.adminStatus === AdminStatus.ACTIVE
  );
}

/** SUPER_ADMIN implicitly holds every permission group (BR-9). */
export function hasAdminPermission(user: AuthenticatedUser, group: PermissionGroup): boolean {
  if (!isActiveAdmin(user)) return false;
  return user.accountType === AccountType.SUPER_ADMIN || user.adminGrants.includes(group);
}
