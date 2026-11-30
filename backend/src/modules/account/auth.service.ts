import { HttpStatus, Injectable } from '@nestjs/common';
import { Account, AdminStatus, Session } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { SessionService } from '../../common/auth/session.service';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

/** UC-04 BR-5: 5 wrong passwords in a row pause sign-in for that email for 15 minutes. */
export const MAX_FAILED_LOGINS = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

export const LoginError = {
  /** 401 — wrong email or password; never says which (BR-4). */
  INVALID_CREDENTIALS: 'ERR-UC04-01',
  /** 429 — too many wrong passwords, paused for 15 minutes (Alt-02). */
  TOO_MANY_ATTEMPTS: 'ERR-UC04-02',
  /** 403 — right password but the admin account is locked (Alt-10, BR-9). */
  ADMIN_LOCKED: 'ERR-UC04-07',
} as const;

/** Compared against when the email is unknown, so both paths cost one bcrypt check (BR-4). */
let dummyHash: string | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync(randomBytes(16).toString('hex'), 10));

type LoginAccount = Pick<
  Account,
  'id' | 'accountType' | 'adminStatus' | 'passwordHash' | 'failedLoginAttempts' | 'lockedUntil'
>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  /**
   * UC-04 step 4: checks the lock, then the password, then the admin status (BR-9), and only
   * then creates a session. Returns the raw session token for the cookie.
   */
  async login(
    email: string,
    password: string,
    now = new Date(),
  ): Promise<{ accountId: string; token: string; session: Session }> {
    const account = await this.prisma.account.findFirst({
      where: { email: { equals: email.trim(), mode: 'insensitive' } },
      select: {
        id: true,
        accountType: true,
        adminStatus: true,
        passwordHash: true,
        failedLoginAttempts: true,
        lockedUntil: true,
      },
    });

    if (!account) {
      await bcrypt.compare(password, getDummyHash());
      throw invalidCredentials();
    }

    if (account.lockedUntil && account.lockedUntil > now) throw tooManyAttempts();

    // Accounts created by Google sign-in have no password (Alt-03) and never match here.
    const matches = await bcrypt.compare(password, account.passwordHash ?? getDummyHash());
    const passwordOk = matches && account.passwordHash !== null;

    if (!passwordOk) {
      await this.recordFailure(account, now);
    }

    if (account.failedLoginAttempts > 0 || account.lockedUntil) {
      await this.prisma.account.update({
        where: { id: account.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    if (account.adminStatus === AdminStatus.LOCKED) {
      throw new BusinessException(
        LoginError.ADMIN_LOCKED,
        'Tài khoản quản trị này đã bị khóa. Liên hệ Trưởng BQL để được hỗ trợ.',
        HttpStatus.FORBIDDEN,
      );
    }

    const { token, session } = await this.sessions.create(account);
    return { accountId: account.id, token, session };
  }

  /** Counts a wrong password; the 5th in a row starts the 15-minute pause and resets the count. */
  private async recordFailure(account: LoginAccount, now: Date): Promise<never> {
    const { failedLoginAttempts } = await this.prisma.account.update({
      where: { id: account.id },
      data: { failedLoginAttempts: { increment: 1 } },
      select: { failedLoginAttempts: true },
    });
    if (failedLoginAttempts < MAX_FAILED_LOGINS) throw invalidCredentials();

    await this.prisma.account.update({
      where: { id: account.id },
      data: { failedLoginAttempts: 0, lockedUntil: new Date(now.getTime() + LOGIN_LOCK_MS) },
    });
    throw tooManyAttempts();
  }
}

function invalidCredentials() {
  return new BusinessException(
    LoginError.INVALID_CREDENTIALS,
    'Email hoặc mật khẩu không đúng.',
    HttpStatus.UNAUTHORIZED,
  );
}

function tooManyAttempts() {
  return new BusinessException(
    LoginError.TOO_MANY_ATTEMPTS,
    'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.',
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
