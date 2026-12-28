import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountType, AdminStatus, PermissionGroup, Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { isValidPassword } from '../account/auth.service';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VN_PHONE_PATTERN = /^0\d{9}$/;
const VALID_GROUPS = new Set<string>(Object.values(PermissionGroup));
const VALID_STATUSES = new Set<string>(Object.values(AdminStatus));

export const AdminAccountError = {
  INVALID_INPUT: 'ERR-UC34-01',
  EMAIL_TAKEN: 'ERR-UC34-02',
  SUPER_ADMIN_PROTECTED: 'ERR-UC34-03',
  FORBIDDEN: 'ERR-UC34-04',
  LOAD_FAILED: 'ERR-UC34-05',
} as const;

export interface AdminAccountItem {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  accountType: AccountType;
  adminStatus: AdminStatus;
  lockReason: string | null;
  adminGrants: PermissionGroup[];
  createdAt: Date;
}

const ADMIN_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  accountType: true,
  adminStatus: true,
  lockReason: true,
  createdAt: true,
  adminGrants: { select: { permissionGroup: true } },
} satisfies Prisma.AccountSelect;

type RawAdminAccount = Prisma.AccountGetPayload<{ select: typeof ADMIN_SELECT }>;

function toAdminItem(row: RawAdminAccount): AdminAccountItem {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    accountType: row.accountType,
    adminStatus: row.adminStatus ?? AdminStatus.ACTIVE,
    lockReason: row.lockReason,
    adminGrants: row.adminGrants.map((g) => g.permissionGroup),
    createdAt: row.createdAt,
  };
}

function invalidInput(field: string, message?: string) {
  return new BusinessException(
    AdminAccountError.INVALID_INPUT,
    message ??
      'Thông tin chưa hợp lệ hoặc chưa chọn nhóm quyền. Vui lòng kiểm tra lại các trường được đánh dấu.',
    HttpStatus.UNPROCESSABLE_ENTITY,
    { field },
  );
}

function emailTaken() {
  return new BusinessException(
    AdminAccountError.EMAIL_TAKEN,
    'Email này đã gắn với một tài khoản khác trên hệ thống.',
    HttpStatus.CONFLICT,
    { field: 'email' },
  );
}

function superAdminProtected() {
  return new BusinessException(
    AdminAccountError.SUPER_ADMIN_PROTECTED,
    'Không thể tự khóa hoặc thay đổi quyền của tài khoản Trưởng BQL.',
    HttpStatus.FORBIDDEN,
  );
}

function normalizePhone(raw?: string | null): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  if (!VN_PHONE_PATTERN.test(trimmed)) {
    throw invalidInput('phone', 'Số điện thoại cần gồm đúng 10 chữ số (bắt đầu bằng 0).');
  }
  return trimmed;
}

function normalizePermissionGroups(raw: string[] | undefined): PermissionGroup[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw invalidInput('permissionGroups', 'Vui lòng chọn ít nhất một nhóm quyền.');
  }
  const unique: PermissionGroup[] = [];
  for (const value of raw) {
    if (!VALID_GROUPS.has(value)) {
      throw invalidInput('permissionGroups');
    }
    const group = value as PermissionGroup;
    if (!unique.includes(group)) unique.push(group);
  }
  return unique;
}

/** UC-34: Super Admin management of admin accounts, permission groups, lock status and password resets. */
@Injectable()
export class AdminAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async list(filters: {
    status?: string;
    permissionGroup?: string;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    items: AdminAccountItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const andClauses: Prisma.AccountWhereInput[] = [];

    if (filters.status && VALID_STATUSES.has(filters.status)) {
      andClauses.push({ adminStatus: filters.status as AdminStatus });
    }

    if (filters.permissionGroup && VALID_GROUPS.has(filters.permissionGroup)) {
      const group = filters.permissionGroup as PermissionGroup;
      // Super Admin holds every permission group implicitly (BR-3).
      andClauses.push({
        OR: [
          { accountType: AccountType.SUPER_ADMIN },
          { adminGrants: { some: { permissionGroup: group } } },
        ],
      });
    }

    const q = filters.q?.trim();
    if (q) {
      andClauses.push({
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.AccountWhereInput = {
      accountType: { in: [AccountType.SUPER_ADMIN, AccountType.ADMIN] },
      ...(andClauses.length ? { AND: andClauses } : {}),
    };

    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(50, Math.max(1, filters.limit ?? 10));

    const [total, rows] = await Promise.all([
      this.prisma.account.count({ where }),
      this.prisma.account.findMany({
        where,
        select: ADMIN_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: rows.map(toAdminItem),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async create(
    actorId: string,
    input: {
      fullName: string;
      email: string;
      phone?: string;
      password: string;
      permissionGroups: string[];
      actorPassword: string;
    },
  ): Promise<AdminAccountItem> {
    const fullName = input.fullName.trim();
    const email = input.email.trim().toLowerCase();
    if (!fullName || fullName.length > 100) {
      throw invalidInput('fullName', 'Vui lòng nhập họ tên (tối đa 100 ký tự).');
    }
    if (!EMAIL_PATTERN.test(email) || email.length > 100) {
      throw invalidInput('email', 'Email chưa đúng định dạng.');
    }
    const phone = normalizePhone(input.phone);
    if (!isValidPassword(input.password)) {
      throw invalidInput('password', 'Mật khẩu cần từ 8 đến 64 ký tự, gồm cả chữ và số.');
    }
    const groups = normalizePermissionGroups(input.permissionGroups);
    await this.verifyActorPassword(actorId, input.actorPassword);

    const existing = await this.prisma.account.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) throw emailTaken();

    const passwordHash = await bcrypt.hash(
      input.password,
      Number(this.config.get('BCRYPT_ROUNDS', 10)),
    );
    try {
      const created = await this.prisma.account.create({
        data: {
          fullName,
          email,
          phone,
          passwordHash,
          accountType: AccountType.ADMIN,
          adminStatus: AdminStatus.ACTIVE,
          adminGrants: {
            create: groups.map((permissionGroup) => ({ permissionGroup })),
          },
        },
        select: ADMIN_SELECT,
      });
      return toAdminItem(created);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw emailTaken();
      }
      throw err;
    }
  }

  async update(
    id: string,
    actorId: string,
    input: { fullName: string; phone?: string; permissionGroups: string[]; actorPassword: string },
  ): Promise<AdminAccountItem> {
    const target = await this.findAdminOrThrow(id);
    if (target.accountType === AccountType.SUPER_ADMIN || target.id === actorId) {
      throw superAdminProtected();
    }

    const fullName = input.fullName.trim();
    if (!fullName || fullName.length > 100) {
      throw invalidInput('fullName', 'Vui lòng nhập họ tên (tối đa 100 ký tự).');
    }
    const phone = normalizePhone(input.phone);
    const groups = normalizePermissionGroups(input.permissionGroups);
    await this.verifyActorPassword(actorId, input.actorPassword);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.adminGrant.deleteMany({ where: { accountId: target.id } });
      return tx.account.update({
        where: { id: target.id },
        data: {
          fullName,
          phone,
          adminGrants: {
            create: groups.map((permissionGroup) => ({ permissionGroup })),
          },
        },
        select: ADMIN_SELECT,
      });
    });

    return toAdminItem(updated);
  }

  async setLockStatus(
    id: string,
    actorId: string,
    rawStatus: string,
    rawReason?: string,
    actorPassword?: string,
  ): Promise<AdminAccountItem> {
    const target = await this.findAdminOrThrow(id);
    if (target.accountType === AccountType.SUPER_ADMIN || target.id === actorId) {
      throw superAdminProtected();
    }
    if (!VALID_STATUSES.has(rawStatus)) {
      throw invalidInput('status');
    }
    const status = rawStatus as AdminStatus;
    const trimmedReason = rawReason?.trim() ?? '';
    if (status === AdminStatus.LOCKED && trimmedReason.length > 300) {
      throw invalidInput('reason', 'Lý do khóa tối đa 300 ký tự.');
    }
    await this.verifyActorPassword(actorId, actorPassword ?? '');
    const lockReason = status === AdminStatus.LOCKED ? trimmedReason || null : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const account = await tx.account.update({
        where: { id: target.id },
        data: { adminStatus: status, lockReason },
        select: ADMIN_SELECT,
      });
      // BR-6: locking revokes every active session in the same transaction.
      if (status === AdminStatus.LOCKED) {
        await tx.session.updateMany({
          where: { accountId: target.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return account;
    });

    return toAdminItem(updated);
  }

  async resetPassword(
    id: string,
    actorId: string,
    password: string,
    actorPassword: string,
  ): Promise<{ id: string; revokedSessions: number }> {
    const target = await this.findAdminOrThrow(id);
    if (target.accountType === AccountType.SUPER_ADMIN || target.id === actorId) {
      throw superAdminProtected();
    }
    if (!isValidPassword(password)) {
      throw invalidInput('password', 'Mật khẩu cần từ 8 đến 64 ký tự, gồm cả chữ và số.');
    }
    await this.verifyActorPassword(actorId, actorPassword);

    const passwordHash = await bcrypt.hash(password, Number(this.config.get('BCRYPT_ROUNDS', 10)));
    const revokedSessions = await this.prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: target.id },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      // BR-8: password reset ends all active sessions so the admin signs in with the new password.
      const res = await tx.session.updateMany({
        where: { accountId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return res.count;
    });

    return { id: target.id, revokedSessions };
  }

  private async verifyActorPassword(actorId: string, actorPassword: string): Promise<void> {
    if (!actorPassword) {
      throw invalidInput('actorPassword', 'Vui lòng nhập mật khẩu Trưởng BQL để xác nhận.');
    }
    const actor = await this.prisma.account.findFirst({
      where: { id: actorId, accountType: AccountType.SUPER_ADMIN },
      select: { passwordHash: true },
    });
    const ok =
      Boolean(actor?.passwordHash) && (await bcrypt.compare(actorPassword, actor!.passwordHash!));
    if (!ok) {
      throw invalidInput('actorPassword', 'Mật khẩu xác nhận của Trưởng BQL không đúng.');
    }
  }

  private async findAdminOrThrow(id: string) {
    const account = await this.prisma.account.findFirst({
      where: {
        id,
        accountType: { in: [AccountType.SUPER_ADMIN, AccountType.ADMIN] },
      },
      select: { id: true, accountType: true, adminStatus: true },
    });
    if (!account) {
      throw new BusinessException(
        'ERR-SYS-04',
        'Không tìm thấy tài khoản quản trị viên.',
        HttpStatus.NOT_FOUND,
      );
    }
    return account;
  }
}
