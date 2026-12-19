import { AccountType, AdminStatus, PermissionGroup, Prisma } from '@prisma/client';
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

/**
 * Ids of the accounts that `hasAdminPermission(user, group)` accepts: active SUPER_ADMIN plus active
 * ADMIN holding `group`. Call it inside the business transaction to snapshot notification
 * recipients at event time (UC-29 BR-2, UC-34 BR-6: a locked admin receives nothing new).
 */
export async function findAdminIdsWithPermission(
  db: Prisma.TransactionClient,
  group: PermissionGroup,
): Promise<string[]> {
  const admins = await db.account.findMany({
    where: {
      adminStatus: AdminStatus.ACTIVE,
      OR: [
        { accountType: AccountType.SUPER_ADMIN },
        { accountType: AccountType.ADMIN, adminGrants: { some: { permissionGroup: group } } },
      ],
    },
    select: { id: true },
  });
  return admins.map((a) => a.id);
}
