import { CanActivate, ExecutionContext, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { Request } from 'express';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';

/**
 * Protects /internal/jobs/*.
 * - production: requires a Google-signed OIDC ID token (Cloud Scheduler → "Add OIDC token") whose
 *   audience is JOBS_AUDIENCE and whose email is the JOBS_INVOKER_EMAIL service account.
 * - development / test: open, so you can trigger jobs locally with curl or Swagger.
 */
@Injectable()
export class JobsInvokerGuard implements CanActivate {
  private readonly logger = new Logger(JobsInvokerGuard.name);
  private readonly oauth = new OAuth2Client();

  constructor(private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.config.get('NODE_ENV') !== 'production') return true;

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization ?? '';
    const idToken = header.startsWith('Bearer ') ? header.slice(7) : '';
    try {
      const ticket = await this.oauth.verifyIdToken({
        idToken,
        audience: this.config.getOrThrow<string>('JOBS_AUDIENCE'),
      });
      const payload = ticket.getPayload();
      if (payload?.email_verified && payload.email === this.config.get('JOBS_INVOKER_EMAIL')) {
        return true;
      }
      this.logger.warn(`Rejected job call from ${payload?.email ?? 'unknown principal'}`);
    } catch (err) {
      this.logger.warn(`Rejected job call: ${(err as Error).message}`);
    }
    throw new BusinessException(SysError.FORBIDDEN, 'Forbidden', HttpStatus.FORBIDDEN);
  }
}
