import {
  BadRequestException,
  HttpStatus,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { validateEnv } from '../config/env.validation';
import { BusinessException } from './exceptions/business.exception';
import { GlobalHttpExceptionFilter } from './filters/http-exception.filter';

describe('GlobalHttpExceptionFilter', () => {
  const filter = new GlobalHttpExceptionFilter();

  it('passes business exceptions through untouched', () => {
    const { status, body } = filter.toErrorResponse(
      new BusinessException('ERR-UC31-02', 'Hết hàng', HttpStatus.CONFLICT),
    );
    expect(status).toBe(409);
    expect(body).toEqual({ code: 'ERR-UC31-02', message: 'Hết hàng' });
  });

  it('maps validation arrays to 422 ERR-SYS-07 with field errors', () => {
    const { status, body } = filter.toErrorResponse(
      new BadRequestException(['email must be an email']),
    );
    expect(status).toBe(422);
    expect(body.code).toBe('ERR-SYS-07');
    expect(body.details).toEqual({ errors: ['email must be an email'] });
  });

  it('uses catalog codes for framework errors', () => {
    expect(filter.toErrorResponse(new UnauthorizedException()).body.code).toBe('ERR-UC04-05');
    expect(filter.toErrorResponse(new NotFoundException()).body.code).toBe('ERR-SYS-06');
    expect(filter.toErrorResponse(new PayloadTooLargeException()).body.code).toBe('ERR-SYS-08');
  });

  it('turns Prisma unique violations into 409 instead of 500', () => {
    const err = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target: ['email'] },
    });
    const { status, body } = filter.toErrorResponse(err);
    expect(status).toBe(409);
    expect(body.code).toBe('ERR-SYS-09');
  });

  it('never leaks internals of unknown errors', () => {
    const { status, body } = filter.toErrorResponse(new Error('password=hunter2'));
    expect(status).toBe(500);
    expect(body).toEqual({ code: 'ERR-SYS-04', message: expect.any(String) });
    expect(JSON.stringify(body)).not.toContain('hunter2');
  });
});

describe('validateEnv', () => {
  const base = {
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    MINIO_ENDPOINT: 'localhost',
    MINIO_ACCESS_KEY: 'a',
    MINIO_SECRET_KEY: 'b',
  };

  it('accepts a minimal development config and applies defaults', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(3001);
    expect(env.SCHEDULER_MODE).toBe('inprocess');
    expect(env.COOKIE_SECURE).toBe(false);
  });

  it('coerces strings from process.env', () => {
    const env = validateEnv({ ...base, PORT: '8080', COOKIE_SECURE: 'true' });
    expect(env.PORT).toBe(8080);
    expect(env.COOKIE_SECURE).toBe(true);
  });

  it('lists every problem at once', () => {
    expect(() => validateEnv({ STORAGE_DRIVER: 'gcs', SCHEDULER_MODE: 'cron' })).toThrow(
      /DATABASE_URL[\s\S]*SCHEDULER_MODE[\s\S]*GCS_PUBLIC_BUCKET/,
    );
  });

  it('refuses unsafe production settings', () => {
    expect(() =>
      validateEnv({
        ...base,
        NODE_ENV: 'production',
        DEV_LOGIN_ENABLED: 'true',
        COOKIE_SECURE: 'false',
      }),
    ).toThrow(/DEV_LOGIN_ENABLED[\s\S]*COOKIE_SECURE/);
  });
});
