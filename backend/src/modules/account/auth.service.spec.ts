import { AccountType, AdminStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { SessionService } from '../../common/auth/session.service';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuthService, LOGIN_LOCK_MS } from './auth.service';

const PASSWORD = 'Vcraft@2026';
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

interface FakeAccount {
  id: string;
  email: string;
  accountType: AccountType;
  adminStatus: AdminStatus | null;
  passwordHash: string | null;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
}

/** In-memory stand-in for the two Prisma calls AuthService makes. */
function setup(accounts: FakeAccount[]) {
  const byEmail = (email: string) =>
    accounts.find((a) => a.email.toLowerCase() === email.toLowerCase()) ?? null;
  const prisma = {
    account: {
      findFirst: jest.fn(({ where }) => Promise.resolve(byEmail(where.email.equals))),
      update: jest.fn(({ where, data }) => {
        const account = accounts.find((a) => a.id === where.id)!;
        if (typeof data.failedLoginAttempts === 'object') {
          account.failedLoginAttempts += data.failedLoginAttempts.increment;
        } else if (data.failedLoginAttempts !== undefined) {
          account.failedLoginAttempts = data.failedLoginAttempts;
        }
        if ('lockedUntil' in data) account.lockedUntil = data.lockedUntil;
        return Promise.resolve({ ...account });
      }),
    },
  };
  const sessions = {
    create: jest.fn(() =>
      Promise.resolve({ token: 'tok', session: { id: 's-1', expiresAt: new Date() } }),
    ),
  };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    sessions as unknown as SessionService,
  );
  return { service, sessions };
}

const buyer = (overrides: Partial<FakeAccount> = {}): FakeAccount => ({
  id: 'buyer-1',
  email: 'buyer@vcraft.vn',
  accountType: AccountType.BUYER,
  adminStatus: null,
  passwordHash,
  failedLoginAttempts: 0,
  lockedUntil: null,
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

describe('AuthService.login (UC-04)', () => {
  it('TC-4.1: signs in with the right email and password, case-insensitive email', async () => {
    const { service, sessions } = setup([buyer()]);
    const result = await service.login('Buyer@VCraft.vn ', PASSWORD);
    expect(result.accountId).toBe('buyer-1');
    expect(sessions.create).toHaveBeenCalledTimes(1);
  });

  it('TC-4.2: wrong password and unknown email return the same ERR-UC04-01', async () => {
    const { service, sessions } = setup([buyer()]);
    expect(await codeOf(service.login('buyer@vcraft.vn', 'wrong-pass'))).toBe('ERR-UC04-01');
    expect(await codeOf(service.login('nobody@vcraft.vn', PASSWORD))).toBe('ERR-UC04-01');
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('TC-4.3: the 5th wrong password locks the email for 15 minutes, even for the right one', async () => {
    const account = buyer();
    const { service } = setup([account]);
    const now = new Date('2026-11-29T10:00:00Z');
    for (let i = 1; i <= 4; i++) {
      expect(await codeOf(service.login(account.email, 'wrong-pass', now))).toBe('ERR-UC04-01');
    }
    expect(await codeOf(service.login(account.email, 'wrong-pass', now))).toBe('ERR-UC04-02');
    expect(await codeOf(service.login(account.email, PASSWORD, now))).toBe('ERR-UC04-02');

    const later = new Date(now.getTime() + LOGIN_LOCK_MS + 1000);
    expect(await codeOf(service.login(account.email, PASSWORD, later))).toBe('OK');
    expect(account).toMatchObject({ failedLoginAttempts: 0, lockedUntil: null });
  });

  it('resets the wrong-password count after a successful sign-in', async () => {
    const account = buyer({ failedLoginAttempts: 3 });
    const { service } = setup([account]);
    await service.login(account.email, PASSWORD);
    expect(account.failedLoginAttempts).toBe(0);
  });

  it('TC-4.14: locked admin with the right password gets ERR-UC04-07 and no session', async () => {
    const admin = buyer({
      id: 'admin-1',
      email: 'admin.locked@vcraft.vn',
      accountType: AccountType.ADMIN,
      adminStatus: AdminStatus.LOCKED,
    });
    const { service, sessions } = setup([admin]);
    expect(await codeOf(service.login(admin.email, PASSWORD))).toBe('ERR-UC04-07');
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('TC-4.15: locked admin with a wrong password gets ERR-UC04-01 (BR-9)', async () => {
    const admin = buyer({ accountType: AccountType.ADMIN, adminStatus: AdminStatus.LOCKED });
    const { service } = setup([admin]);
    expect(await codeOf(service.login(admin.email, 'wrong-pass'))).toBe('ERR-UC04-01');
  });

  it('accounts without a password (Google sign-in) never match', async () => {
    const { service } = setup([buyer({ passwordHash: null })]);
    expect(await codeOf(service.login('buyer@vcraft.vn', PASSWORD))).toBe('ERR-UC04-01');
  });
});
