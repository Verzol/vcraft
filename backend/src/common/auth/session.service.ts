import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Account, AccountType, Session } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { Response } from 'express';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { getSessionCookieOptions } from '../utils/cookie.util';

/** Sliding expiry is refreshed at most this often, so authenticated reads do not write on every request. */
export const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Server-side sessions (docs/design/api.md §1): an opaque random token goes to the client
 * (HttpOnly cookie or Bearer), only its SHA-256 hash is stored, so a DB leak cannot be replayed
 * and revocation is a single UPDATE.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  static hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  idleTimeoutMs(accountType: AccountType): number {
    const isAdmin = accountType === AccountType.ADMIN || accountType === AccountType.SUPER_ADMIN;
    return isAdmin
      ? Number(this.config.get('SESSION_IDLE_ADMIN_HOURS', 2)) * 60 * 60 * 1000
      : Number(this.config.get('SESSION_IDLE_BUYER_DAYS', 7)) * 24 * 60 * 60 * 1000;
  }

  /** Creates a session and returns the raw token (shown to the client once, never stored). */
  async create(
    account: Pick<Account, 'id' | 'accountType'>,
  ): Promise<{ token: string; session: Session }> {
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    const session = await this.prisma.session.create({
      data: {
        accountId: account.id,
        tokenHash: SessionService.hashToken(token),
        lastActiveAt: now,
        expiresAt: new Date(now.getTime() + this.idleTimeoutMs(account.accountType)),
      },
    });
    return { token, session };
  }

  /** Extends a session's idle window, throttled to one write per SESSION_TOUCH_INTERVAL_MS. */
  async touch(
    session: Pick<Session, 'id' | 'lastActiveAt'>,
    accountType: AccountType,
    now = new Date(),
  ) {
    if (now.getTime() - session.lastActiveAt.getTime() < SESSION_TOUCH_INTERVAL_MS) return;
    await this.prisma.session.update({
      where: { id: session.id },
      data: {
        lastActiveAt: now,
        expiresAt: new Date(now.getTime() + this.idleTimeoutMs(accountType)),
      },
    });
  }

  async revoke(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Revokes every active session of an account, optionally keeping one (UC-05 password change, UC-34 lock). */
  async revokeAllForAccount(accountId: string, exceptSessionId?: string): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: {
        accountId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  setCookie(res: Response, token: string, expiresAt: Date): void {
    res.cookie(this.cookieName(), token, getSessionCookieOptions(this.config, expiresAt));
  }

  clearCookie(res: Response): void {
    res.clearCookie(this.cookieName(), getSessionCookieOptions(this.config));
  }

  cookieName(): string {
    return this.config.get<string>('SESSION_COOKIE_NAME', 'vcraft_session');
  }
}
