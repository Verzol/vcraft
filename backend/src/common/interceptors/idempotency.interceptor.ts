import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Observable } from 'rxjs';
import { REQUIRE_IDEMPOTENCY_KEY } from '../decorators/auth.decorators';
import { BusinessException } from '../exceptions/business.exception';
import { SysError } from '../exceptions/error-codes';

/**
 * Validates the `Idempotency-Key` header on routes marked @RequireIdempotencyKey() and exposes it as
 * `request.idempotencyKey`. Replay safety itself comes from the database: store the key on the row
 * you create (e.g. orders.idempotency_key, unique per buyer) and, on a unique violation, return the
 * row that already exists instead of creating a second one.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const required = this.reflector.getAllAndOverride<boolean>(REQUIRE_IDEMPOTENCY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<Request & { idempotencyKey?: string }>();
    const key = request.headers['idempotency-key'];

    if (!key || typeof key !== 'string' || key.trim().length < 8 || key.trim().length > 100) {
      throw new BusinessException(
        SysError.BAD_REQUEST,
        'Yêu cầu không hợp lệ. Vui lòng thử lại.',
        HttpStatus.BAD_REQUEST,
        { header: 'Idempotency-Key', rule: '8–100 characters' },
      );
    }

    request.idempotencyKey = key.trim();
    return next.handle();
  }
}
