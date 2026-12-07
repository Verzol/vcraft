import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApplicationStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { BusinessException } from '../../common/exceptions/business.exception';
import { AuthError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { isValidPassword } from './auth.service';

const VN_PHONE_PATTERN = /^0\d{9}$/;
const MAX_FULL_NAME_LENGTH = 100;

/** UC-05 Error Messages; texts match docs/design/error-codes.md §3.1. */
const ProfileError = {
  INVALID_INFO: [
    'ERR-UC05-01',
    'Vui lòng nhập họ tên và số điện thoại hợp lệ (10 chữ số).',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  WRONG_CURRENT_PASSWORD: [
    'ERR-UC05-02',
    'Mật khẩu hiện tại không đúng.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  INVALID_NEW_PASSWORD: [
    'ERR-UC05-03',
    'Mật khẩu mới cần từ 8 đến 64 ký tự, gồm cả chữ và số, và nhập lại phải trùng khớp.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
} as const;

const profileError = (
  [code, message, status]: (typeof ProfileError)[keyof typeof ProfileError],
  field: string,
) => new BusinessException(code, message, status, { field });

/** The signed-in account as the frontend sees it (`GET /me`, `PATCH /me`, `POST /me/password`, `POST /auth/login`). */
@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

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
        // One application row per account (UC-01); a DRAFT has not been sent yet.
        applications: {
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
    const latestStatus = account.applications[0]?.status ?? null;
    const sentStatus = latestStatus === ApplicationStatus.DRAFT ? null : latestStatus;
    return {
      id: account.id,
      email: account.email,
      fullName: account.fullName,
      phone: account.phone,
      accountType: account.accountType,
      adminStatus: account.adminStatus,
      adminGrants: account.adminGrants.map((g) => g.permissionGroup),
      shopId: account.shop?.id ?? null,
      sellerApplicationStatus: sentStatus,
      hasSellerDraft: latestStatus === ApplicationStatus.DRAFT,
    };
  }

  /**
   * UC-05 Main Flow: updates the caller's own full name and optional phone (BR-1 email read-only,
   * BR-2/BR-3 does not touch shops or past order snapshots).
   */
  async updateProfile(accountId: string, input: { fullName: string; phone?: string | null }) {
    const fullName = input.fullName.trim();
    if (!fullName || fullName.length > MAX_FULL_NAME_LENGTH) {
      throw profileError(ProfileError.INVALID_INFO, 'fullName');
    }

    let normalizedPhone: string | null | undefined = undefined;
    if (input.phone !== undefined) {
      const trimmed = (input.phone ?? '').trim();
      if (!trimmed) {
        normalizedPhone = null;
      } else if (!VN_PHONE_PATTERN.test(trimmed)) {
        throw profileError(ProfileError.INVALID_INFO, 'phone');
      } else {
        normalizedPhone = trimmed;
      }
    }

    await this.prisma.account.update({
      where: { id: accountId },
      data: {
        fullName,
        ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
      },
    });

    return this.getProfile(accountId);
  }

  /**
   * UC-05 Alt-01: verifies the current password, saves the new password hash, and revokes every
   * other active session of the account while keeping the caller's current session (BR-4).
   */
  async changePassword(
    accountId: string,
    currentSessionId: string,
    input: { currentPassword: string; newPassword: string; confirmPassword: string },
  ): Promise<{ ok: true }> {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: { id: true, passwordHash: true },
    });
    if (!account) {
      throw new BusinessException(
        AuthError.SESSION_EXPIRED,
        'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const currentPassword = input.currentPassword ?? '';
    const matches =
      Boolean(currentPassword) &&
      account.passwordHash !== null &&
      (await bcrypt.compare(currentPassword, account.passwordHash));
    if (!matches) {
      throw profileError(ProfileError.WRONG_CURRENT_PASSWORD, 'currentPassword');
    }

    if (!isValidPassword(input.newPassword)) {
      throw profileError(ProfileError.INVALID_NEW_PASSWORD, 'newPassword');
    }
    if (input.confirmPassword !== input.newPassword) {
      throw profileError(ProfileError.INVALID_NEW_PASSWORD, 'confirmPassword');
    }

    const passwordHash = await bcrypt.hash(
      input.newPassword,
      Number(this.config.get('BCRYPT_ROUNDS', 10)),
    );
    const now = new Date();

    await this.prisma.$transaction([
      this.prisma.account.update({
        where: { id: accountId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.session.updateMany({
        where: {
          accountId,
          revokedAt: null,
          id: { not: currentSessionId },
        },
        data: { revokedAt: now },
      }),
    ]);

    return { ok: true };
  }
}

export type AccountProfile = Awaited<ReturnType<ProfileService['getProfile']>>;
