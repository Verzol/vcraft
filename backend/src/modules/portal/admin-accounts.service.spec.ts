import { ConfigService } from '@nestjs/config';
import { AccountType, AdminStatus, PermissionGroup, Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AdminAccountsService } from './admin-accounts.service';

interface FakeAccount {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  passwordHash: string | null;
  accountType: AccountType;
  adminStatus: AdminStatus | null;
  lockReason: string | null;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
  adminGrants: { permissionGroup: PermissionGroup }[];
}

function setup(initial: FakeAccount[]) {
  const accounts = initial.map((a) => ({ ...a, adminGrants: [...a.adminGrants] }));
  const revokedFor: string[] = [];

  const matchesClause = (a: FakeAccount, clause: Record<string, unknown>): boolean => {
    if (clause.adminStatus) return a.adminStatus === clause.adminStatus;
    if (clause.accountType) return a.accountType === clause.accountType;
    if (clause.OR) {
      return (clause.OR as Record<string, unknown>[]).some((sub) => matchesClause(a, sub));
    }
    if (clause.adminGrants) {
      const group = (clause.adminGrants as { some?: { permissionGroup?: PermissionGroup } })?.some
        ?.permissionGroup;
      return group ? a.adminGrants.some((g) => g.permissionGroup === group) : false;
    }
    if (clause.fullName) {
      const needle = ((clause.fullName as { contains: string }).contains ?? '').toLowerCase();
      return a.fullName.toLowerCase().includes(needle);
    }
    if (clause.email) {
      const needle = ((clause.email as { contains: string }).contains ?? '').toLowerCase();
      return a.email.toLowerCase().includes(needle);
    }
    if (clause.phone) {
      const needle = ((clause.phone as { contains: string }).contains ?? '').toLowerCase();
      return (a.phone ?? '').toLowerCase().includes(needle);
    }
    return true;
  };

  const filterAccounts = (where?: Record<string, unknown>) =>
    accounts.filter((a) => {
      const accountType = where?.accountType as { in?: AccountType[] } | undefined;
      if (accountType?.in && !accountType.in.includes(a.accountType)) return false;
      const and = where?.AND as Record<string, unknown>[] | undefined;
      if (and && !and.every((c) => matchesClause(a, c))) return false;
      return true;
    });

  const tx = {
    account: {
      count: jest.fn(({ where }) => Promise.resolve(filterAccounts(where).length)),
      findMany: jest.fn(({ where, skip = 0, take }) => {
        const sorted = filterAccounts(where).sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
        );
        const sliced = take !== undefined ? sorted.slice(skip, skip + take) : sorted;
        return Promise.resolve(sliced);
      }),
      findFirst: jest.fn(({ where }) => {
        const found = accounts.find((a) => {
          if (where.id && a.id !== where.id) return false;
          if (where.email?.equals && a.email.toLowerCase() !== where.email.equals.toLowerCase())
            return false;
          if (where.accountType?.in && !where.accountType.in.includes(a.accountType)) return false;
          return true;
        });
        return Promise.resolve(found ?? null);
      }),
      create: jest.fn(({ data }) => {
        const created: FakeAccount = {
          id: `admin-${accounts.length + 1}`,
          fullName: data.fullName,
          email: data.email,
          phone: data.phone ?? null,
          passwordHash: data.passwordHash,
          accountType: data.accountType,
          adminStatus: data.adminStatus,
          lockReason: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
          createdAt: new Date(),
          adminGrants: data.adminGrants?.create ?? [],
        };
        accounts.push(created);
        return Promise.resolve(created);
      }),
      update: jest.fn(({ where, data }) => {
        const target = accounts.find((a) => a.id === where.id)!;
        if (data.fullName !== undefined) target.fullName = data.fullName;
        if (data.phone !== undefined) target.phone = data.phone;
        if (data.adminStatus !== undefined) target.adminStatus = data.adminStatus;
        if (data.lockReason !== undefined) target.lockReason = data.lockReason;
        if (data.passwordHash !== undefined) target.passwordHash = data.passwordHash;
        if (data.failedLoginAttempts !== undefined)
          target.failedLoginAttempts = data.failedLoginAttempts;
        if (data.lockedUntil !== undefined) target.lockedUntil = data.lockedUntil;
        if (data.adminGrants?.create) target.adminGrants = [...data.adminGrants.create];
        return Promise.resolve({ ...target, adminGrants: [...target.adminGrants] });
      }),
    },
    adminGrant: {
      deleteMany: jest.fn(({ where }) => {
        const target = accounts.find((a) => a.id === where.accountId);
        if (target) target.adminGrants = [];
        return Promise.resolve({ count: 1 });
      }),
    },
    session: {
      updateMany: jest.fn(({ where }) => {
        revokedFor.push(where.accountId);
        return Promise.resolve({ count: 2 });
      }),
    },
  };

  const prisma = {
    ...tx,
    $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  const config = {
    get: (_key: string, fallback: unknown) => (_key === 'BCRYPT_ROUNDS' ? 4 : fallback),
  };
  const service = new AdminAccountsService(
    prisma as unknown as PrismaService,
    config as unknown as ConfigService,
  );
  return { service, prisma, accounts, revokedFor };
}

const SUPER_PASSWORD = 'Vcraft@2026';
const SUPER_HASH = bcrypt.hashSync(SUPER_PASSWORD, 4);

const superAdmin = (): FakeAccount => ({
  id: 'super-1',
  fullName: 'Trưởng BQL',
  email: 'super@vcraft.vn',
  phone: null,
  passwordHash: SUPER_HASH,
  accountType: AccountType.SUPER_ADMIN,
  adminStatus: AdminStatus.ACTIVE,
  lockReason: null,
  failedLoginAttempts: 0,
  lockedUntil: null,
  createdAt: new Date('2026-11-01T00:00:00Z'),
  adminGrants: [],
});

const regularAdmin = (overrides: Partial<FakeAccount> = {}): FakeAccount => ({
  id: 'admin-1',
  fullName: 'Cán bộ A',
  email: 'canbo.a@phuvinh.vn',
  phone: '0912345678',
  passwordHash: 'hash',
  accountType: AccountType.ADMIN,
  adminStatus: AdminStatus.ACTIVE,
  lockReason: null,
  failedLoginAttempts: 0,
  lockedUntil: null,
  createdAt: new Date('2026-11-10T00:00:00Z'),
  adminGrants: [{ permissionGroup: PermissionGroup.NEWS }],
  ...overrides,
});

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof BusinessException) return err.code;
    throw err;
  }
  return 'OK';
}

describe('AdminAccountsService (UC-34)', () => {
  it('lists admins newest first and filters by status and permission group', async () => {
    const locked = regularAdmin({
      id: 'admin-2',
      email: 'locked@phuvinh.vn',
      adminStatus: AdminStatus.LOCKED,
      createdAt: new Date('2026-11-20T00:00:00Z'),
      adminGrants: [{ permissionGroup: PermissionGroup.TRANSACTION_MONITORING }],
    });
    const { service } = setup([superAdmin(), regularAdmin(), locked]);

    const all = await service.list({});
    expect(all.items.map((a) => a.id)).toEqual(['admin-2', 'admin-1', 'super-1']);

    const lockedOnly = await service.list({ status: AdminStatus.LOCKED });
    expect(lockedOnly.items.map((a) => a.id)).toEqual(['admin-2']);

    const newsOnly = await service.list({ permissionGroup: PermissionGroup.NEWS });
    expect(newsOnly.items.map((a) => a.id)).toEqual(['admin-1', 'super-1']);

    const byPhone = await service.list({ q: '09123456' });
    expect(byPhone.items.map((a) => a.id)).toEqual(['admin-2', 'admin-1']);

    const byEmailAndGroup = await service.list({
      q: 'locked@',
      permissionGroup: PermissionGroup.TRANSACTION_MONITORING,
    });
    expect(byEmailAndGroup.items.map((a) => a.id)).toEqual(['admin-2']);
  });

  it('AC-01: creates an active Admin with lowercased email, hashed password and deduplicated grants', async () => {
    const { service, accounts } = setup([superAdmin()]);
    const created = await service.create('super-1', {
      fullName: ' Nguyễn Văn Minh ',
      email: ' CanBo1@PhuVinh.vn ',
      phone: '0987654321',
      password: 'Admin2026',
      permissionGroups: [PermissionGroup.MODERATION_CATALOG, PermissionGroup.MODERATION_CATALOG],
      actorPassword: SUPER_PASSWORD,
    });

    expect(created.email).toBe('canbo1@phuvinh.vn');
    expect(created.accountType).toBe(AccountType.ADMIN);
    expect(created.adminStatus).toBe(AdminStatus.ACTIVE);
    expect(created.adminGrants).toEqual([PermissionGroup.MODERATION_CATALOG]);
    const saved = accounts.find((a) => a.id === created.id)!;
    expect(bcrypt.compareSync('Admin2026', saved.passwordHash!)).toBe(true);
  });

  it.each([
    ['blank name', { fullName: '  ' }],
    ['bad email', { email: 'not-an-email' }],
    ['bad phone', { phone: '091234567' }],
    ['weak password no digit', { password: 'abcdefgh' }],
    ['weak password short', { password: 'abc12' }],
    ['no permission groups', { permissionGroups: [] }],
    ['unknown permission group', { permissionGroups: ['UNKNOWN'] }],
    ['missing actorPassword', { actorPassword: '' }],
    ['wrong actorPassword', { actorPassword: 'WrongPassword1' }],
  ])('AC-02: rejects invalid input (%s) with ERR-UC34-01', async (_label, overrides) => {
    const { service } = setup([superAdmin()]);
    const input = {
      fullName: 'Nguyễn Văn Minh',
      email: 'canbo1@phuvinh.vn',
      phone: '0912345678',
      password: 'Admin2026',
      permissionGroups: [PermissionGroup.MODERATION_CATALOG],
      actorPassword: SUPER_PASSWORD,
      ...overrides,
    };
    expect(await codeOf(service.create('super-1', input))).toBe('ERR-UC34-01');
  });

  it('AC-03: rejects duplicate email across any role (case-insensitive) with ERR-UC34-02', async () => {
    const buyer: FakeAccount = {
      ...regularAdmin({
        id: 'buyer-1',
        email: 'lan.tran@gmail.com',
        accountType: AccountType.BUYER,
        adminStatus: null,
      }),
    };
    const { service, prisma } = setup([superAdmin(), buyer]);

    expect(
      await codeOf(
        service.create('super-1', {
          fullName: 'Trần Thị Lan',
          email: 'Lan.Tran@Gmail.com ',
          password: 'Admin2026',
          permissionGroups: [PermissionGroup.NEWS],
          actorPassword: SUPER_PASSWORD,
        }),
      ),
    ).toBe('ERR-UC34-02');
    expect(prisma.account.create).not.toHaveBeenCalled();
  });

  it('AC-03: handles parallel duplicate email P2002 with ERR-UC34-02', async () => {
    const { service, prisma } = setup([superAdmin()]);
    prisma.account.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }),
    );
    expect(
      await codeOf(
        service.create('super-1', {
          fullName: 'Cán bộ',
          email: 'dup@phuvinh.vn',
          password: 'Admin2026',
          permissionGroups: [PermissionGroup.NEWS],
          actorPassword: SUPER_PASSWORD,
        }),
      ),
    ).toBe('ERR-UC34-02');
  });

  it('AC-04: updates admin profile and replaces permission groups atomically', async () => {
    const { service } = setup([superAdmin(), regularAdmin()]);
    expect(
      await codeOf(
        service.update('admin-1', 'super-1', {
          fullName: 'Cán bộ A (Mới)',
          phone: '',
          permissionGroups: [PermissionGroup.TRANSACTION_MONITORING],
          actorPassword: 'WrongPassword1',
        }),
      ),
    ).toBe('ERR-UC34-01');

    const updated = await service.update('admin-1', 'super-1', {
      fullName: 'Cán bộ A (Mới)',
      phone: '',
      permissionGroups: [PermissionGroup.TRANSACTION_MONITORING],
      actorPassword: SUPER_PASSWORD,
    });
    expect(updated.fullName).toBe('Cán bộ A (Mới)');
    expect(updated.phone).toBeNull();
    expect(updated.adminGrants).toEqual([PermissionGroup.TRANSACTION_MONITORING]);
  });

  it('AC-05 & AC-06: locks admin with optional reason and revokes sessions, then unlocks clearing reason', async () => {
    const { service, revokedFor } = setup([superAdmin(), regularAdmin()]);

    const locked = await service.setLockStatus(
      'admin-1',
      'super-1',
      AdminStatus.LOCKED,
      '  Cán bộ chuyển công tác  ',
      SUPER_PASSWORD,
    );
    expect(locked.adminStatus).toBe(AdminStatus.LOCKED);
    expect(locked.lockReason).toBe('Cán bộ chuyển công tác');
    expect(revokedFor).toEqual(['admin-1']);

    const unlocked = await service.setLockStatus(
      'admin-1',
      'super-1',
      AdminStatus.ACTIVE,
      undefined,
      SUPER_PASSWORD,
    );
    expect(unlocked.adminStatus).toBe(AdminStatus.ACTIVE);
    expect(unlocked.lockReason).toBeNull();
    expect(unlocked.adminGrants).toEqual([PermissionGroup.NEWS]);
    expect(revokedFor).toEqual(['admin-1']);
  });

  it('AC-07: resets password, hashes it and revokes all active sessions', async () => {
    const { service, accounts, revokedFor } = setup([superAdmin(), regularAdmin()]);
    const res = await service.resetPassword('admin-1', 'super-1', 'NewPass2026', SUPER_PASSWORD);
    expect(res).toEqual({ id: 'admin-1', revokedSessions: 2 });
    expect(revokedFor).toEqual(['admin-1']);
    const saved = accounts.find((a) => a.id === 'admin-1')!;
    expect(bcrypt.compareSync('NewPass2026', saved.passwordHash!)).toBe(true);
  });

  it('AC-08: protects Super Admin from update, lock and password reset with ERR-UC34-03', async () => {
    const { service } = setup([superAdmin()]);
    expect(
      await codeOf(
        service.update('super-1', 'super-1', {
          fullName: 'Hack',
          permissionGroups: [PermissionGroup.NEWS],
          actorPassword: SUPER_PASSWORD,
        }),
      ),
    ).toBe('ERR-UC34-03');
    expect(
      await codeOf(
        service.setLockStatus('super-1', 'super-1', AdminStatus.LOCKED, undefined, SUPER_PASSWORD),
      ),
    ).toBe('ERR-UC34-03');
    expect(
      await codeOf(service.resetPassword('super-1', 'super-1', 'NewPass2026', SUPER_PASSWORD)),
    ).toBe('ERR-UC34-03');
  });
});
