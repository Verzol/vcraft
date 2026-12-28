import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Account, AccountType, AdminStatus, Prisma, Session } from '@prisma/client';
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

/** UC-03 Error Messages; texts match docs/design/error-codes.md. */
const RegisterError = {
  EMAIL_TAKEN: [
    'ERR-UC03-01',
    'Email này đã được sử dụng. Vui lòng dùng email khác hoặc đăng nhập.',
    HttpStatus.CONFLICT,
  ],
  WEAK_PASSWORD: [
    'ERR-UC03-02',
    'Mật khẩu cần từ 8 đến 64 ký tự, gồm cả chữ và số.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  PASSWORD_MISMATCH: [
    'ERR-UC03-03',
    'Mật khẩu nhập lại không khớp.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  INVALID_NAME: ['ERR-UC03-04', 'Vui lòng nhập họ tên.', HttpStatus.UNPROCESSABLE_ENTITY],
  INVALID_EMAIL: [
    'ERR-UC03-04',
    'Email chưa đúng định dạng, ví dụ: lan.tran@gmail.com.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
  TERMS_NOT_ACCEPTED: [
    'ERR-UC03-05',
    'Vui lòng đồng ý Điều khoản sử dụng để tạo tài khoản.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  ],
} as const;

const registerError = (
  [code, message, status]: (typeof RegisterError)[keyof typeof RegisterError],
  field: string,
) => new BusinessException(code, message, status, { field });

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** UC-03 Data Fields: 8 to 64 characters with at least one letter and one digit. */
export function isValidPassword(password: string): boolean {
  return (
    password.length >= 8 && password.length <= 64 && /\p{L}/u.test(password) && /\d/.test(password)
  );
}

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
    private readonly config: ConfigService,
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

  /**
   * UC-03 steps 4-5: checks the fields in the order of the form (BR-1 email unique, case-insensitive),
   * creates a Buyer (BR-2) and signs it in. Returns the raw session token for the cookie.
   */
  async register(input: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    acceptTerms: boolean;
  }): Promise<{ accountId: string; token: string; session: Session }> {
    const fullName = input.fullName.trim();
    const email = input.email.trim().toLowerCase();
    if (!fullName) throw registerError(RegisterError.INVALID_NAME, 'fullName');
    if (!EMAIL_PATTERN.test(email)) throw registerError(RegisterError.INVALID_EMAIL, 'email');
    if (!isValidPassword(input.password))
      throw registerError(RegisterError.WEAK_PASSWORD, 'password');
    if (input.confirmPassword !== input.password) {
      throw registerError(RegisterError.PASSWORD_MISMATCH, 'confirmPassword');
    }
    if (input.acceptTerms !== true)
      throw registerError(RegisterError.TERMS_NOT_ACCEPTED, 'acceptTerms');

    const taken = await this.prisma.account.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (taken) throw registerError(RegisterError.EMAIL_TAKEN, 'email');

    const passwordHash = await bcrypt.hash(
      input.password,
      Number(this.config.get('BCRYPT_ROUNDS', 10)),
    );
    let account: Pick<Account, 'id' | 'accountType'>;
    try {
      account = await this.prisma.account.create({
        data: { fullName, email, passwordHash, accountType: AccountType.BUYER },
        select: { id: true, accountType: true },
      });
    } catch (err) {
      // Two sign-ups with the same email at once: the unique index decides (BR-1).
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw registerError(RegisterError.EMAIL_TAKEN, 'email');
      }
      throw err;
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
