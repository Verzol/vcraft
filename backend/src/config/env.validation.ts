import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

export const STORAGE_DRIVERS = ['minio', 'gcs'] as const;
export type StorageDriver = (typeof STORAGE_DRIVERS)[number];

/**
 * How scheduled jobs (outbox dispatch + cron groups) are triggered.
 * - `inprocess`: @nestjs/schedule timers inside the API process (local dev, single instance).
 * - `http`: Cloud Scheduler calls POST /api/v1/internal/jobs/:name (Cloud Run, scale to zero).
 * - `off`: nothing runs automatically (tests); jobs can still be called over HTTP.
 */
export const SCHEDULER_MODES = ['inprocess', 'http', 'off'] as const;
export type SchedulerMode = (typeof SCHEDULER_MODES)[number];

export const PAYMENT_DRIVERS = ['mock', 'zalopay'] as const;
export type PaymentDriver = (typeof PAYMENT_DRIVERS)[number];
export const ZALOPAY_REFUND_MODES = ['live', 'mock'] as const;
export type ZaloPayRefundMode = (typeof ZALOPAY_REFUND_MODES)[number];

const toBool = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : String(value).toLowerCase() === 'true';
const toInt = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : Number(value);
const emptyToUndefined = ({ value }: { value: unknown }) => (value === '' ? undefined : value);

/** Every environment variable the backend reads. Defaults are dev-friendly and never secrets. */
export class EnvVars {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @Transform(toInt)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3001;

  @IsString()
  APP_TIMEZONE = 'Asia/Ho_Chi_Minh';

  @IsString()
  CORS_ORIGINS = 'http://localhost:3000';

  /** Public web origin; used for payment return URLs and links in notifications. */
  @IsString()
  PUBLIC_WEB_URL = 'http://localhost:3000';

  @IsString()
  ADMIN_WEB_URL = 'http://localhost:3000/admin';

  @IsString()
  @MinLength(10)
  DATABASE_URL!: string;

  // --- Session cookie ---
  @IsString()
  SESSION_COOKIE_NAME = 'vcraft_session';

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  COOKIE_DOMAIN?: string;

  @Transform(toBool)
  @IsBoolean()
  COOKIE_SECURE = false;

  @Transform(toInt)
  @IsInt()
  @Min(1)
  SESSION_IDLE_BUYER_DAYS = 7;

  @Transform(toInt)
  @IsInt()
  @Min(1)
  SESSION_IDLE_ADMIN_HOURS = 2;

  @Transform(toInt)
  @IsInt()
  @Min(4)
  @Max(15)
  BCRYPT_ROUNDS = 10;

  // --- Object storage ---
  @IsIn(STORAGE_DRIVERS)
  STORAGE_DRIVER: StorageDriver = 'minio';

  @IsOptional() @IsString() MINIO_ENDPOINT?: string;
  @Transform(toInt) @IsOptional() @IsInt() MINIO_PORT?: number;
  @Transform(toBool) @IsOptional() @IsBoolean() MINIO_USE_SSL?: boolean;
  @IsOptional() @IsString() MINIO_ACCESS_KEY?: string;
  @IsOptional() @IsString() MINIO_SECRET_KEY?: string;
  @IsOptional() @IsString() MINIO_PUBLIC_BUCKET?: string;
  @IsOptional() @IsString() MINIO_PRIVATE_BUCKET?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  GCS_PUBLIC_BUCKET?: string;
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  GCS_PRIVATE_BUCKET?: string;

  @IsString()
  STORAGE_PUBLIC_BASE_URL = 'http://localhost:9000/vcraft-public';

  // --- Background jobs ---
  @IsIn(SCHEDULER_MODES)
  SCHEDULER_MODE: SchedulerMode = 'inprocess';

  /** Service-account email Cloud Scheduler signs its OIDC token with (required for `http` in production). */
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  JOBS_INVOKER_EMAIL?: string;

  /** Expected OIDC audience, usually the API's public URL. */
  @Transform(emptyToUndefined) @IsOptional() @IsString() JOBS_AUDIENCE?: string;

  // --- Developer conveniences (forced off in production) ---
  @Transform(toBool)
  @IsBoolean()
  SWAGGER_ENABLED = true;

  @Transform(toBool)
  @IsBoolean()
  DEV_LOGIN_ENABLED = false;

  // --- Payments ---
  @IsIn(PAYMENT_DRIVERS)
  PAYMENT_DRIVER: PaymentDriver = 'mock';

  @Transform(emptyToUndefined) @IsOptional() @IsString() ZALOPAY_APP_ID?: string;
  @Transform(emptyToUndefined) @IsOptional() @IsString() ZALOPAY_KEY1?: string;
  @Transform(emptyToUndefined) @IsOptional() @IsString() ZALOPAY_KEY2?: string;
  ZALOPAY_ENDPOINT = 'https://sb-openapi.zalopay.vn/v2';
  /** mock = refunds are simulated while payments stay real (the sandbox blocks /refund). */
  @IsIn(ZALOPAY_REFUND_MODES)
  ZALOPAY_REFUND_MODE: ZaloPayRefundMode = 'live';
  /** Public URL ZaloPay calls after a payment (`…/api/v1/payments/webhooks/zalopay`); empty = the app's registered one. */
  @Transform(emptyToUndefined) @IsOptional() @IsString() ZALOPAY_CALLBACK_URL?: string;
}

/** Used by ConfigModule: fails fast at boot with every problem listed, instead of at first use. */
export function validateEnv(raw: Record<string, unknown>): EnvVars {
  const env = plainToInstance(EnvVars, raw, { exposeDefaultValues: true });
  const errors = validateSync(env, {
    skipMissingProperties: false,
    whitelist: false,
  });
  const problems = errors.flatMap((e) =>
    Object.values(e.constraints ?? {}).map((msg) => `${e.property}: ${msg}`),
  );

  if (env.PAYMENT_DRIVER === 'zalopay') {
    for (const key of ['ZALOPAY_APP_ID', 'ZALOPAY_KEY1', 'ZALOPAY_KEY2'] as const) {
      if (!env[key]) problems.push(`${key}: required when PAYMENT_DRIVER=zalopay`);
    }
  }
  if (env.STORAGE_DRIVER === 'minio') {
    for (const key of ['MINIO_ENDPOINT', 'MINIO_ACCESS_KEY', 'MINIO_SECRET_KEY'] as const) {
      if (!env[key]) problems.push(`${key}: required when STORAGE_DRIVER=minio`);
    }
  }
  if (env.STORAGE_DRIVER === 'gcs') {
    for (const key of ['GCS_PUBLIC_BUCKET', 'GCS_PRIVATE_BUCKET'] as const) {
      if (!env[key]) problems.push(`${key}: required when STORAGE_DRIVER=gcs`);
    }
  }

  if (env.NODE_ENV === NodeEnv.Production) {
    if (env.DEV_LOGIN_ENABLED) problems.push('DEV_LOGIN_ENABLED: must be false in production');
    if (env.PAYMENT_DRIVER === 'mock' && raw.ALLOW_MOCK_PAYMENTS !== 'true') {
      problems.push(
        'PAYMENT_DRIVER: mock is not allowed in production (set ALLOW_MOCK_PAYMENTS=true for staging demos)',
      );
    }
    if (
      env.PAYMENT_DRIVER === 'zalopay' &&
      env.ZALOPAY_REFUND_MODE === 'mock' &&
      raw.ALLOW_MOCK_PAYMENTS !== 'true'
    ) {
      problems.push(
        'ZALOPAY_REFUND_MODE: mock is not allowed in production (set ALLOW_MOCK_PAYMENTS=true for staging demos)',
      );
    }
    if (env.SCHEDULER_MODE === 'http' && (!env.JOBS_INVOKER_EMAIL || !env.JOBS_AUDIENCE)) {
      problems.push(
        'JOBS_INVOKER_EMAIL and JOBS_AUDIENCE: required when SCHEDULER_MODE=http in production',
      );
    }
    if (!env.COOKIE_SECURE) problems.push('COOKIE_SECURE: must be true in production');
  }

  if (problems.length) {
    throw new Error(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
  }
  return env;
}
