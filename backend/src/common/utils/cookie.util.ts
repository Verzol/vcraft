import { ConfigService } from '@nestjs/config';
import { CookieOptions } from 'express';

/**
 * Shared HttpOnly session cookie options.
 * The browser reaches the API through the Next.js `/api/v1` rewrite, so the cookie is first-party
 * on the web origin and COOKIE_DOMAIN normally stays empty (host-only cookie). Set it only if the
 * API is ever called directly from another subdomain of the same registrable domain.
 */
export function getSessionCookieOptions(config: ConfigService, expiresAt?: Date): CookieOptions {
  const domain = String(config.get('COOKIE_DOMAIN') ?? '').trim();
  // Validated config yields a boolean; raw env (tests) may still be a string.
  const secure = String(config.get('COOKIE_SECURE', false)) === 'true';

  return {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    ...(domain ? { domain } : {}),
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}
