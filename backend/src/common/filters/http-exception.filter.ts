import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';
import { AuthError, SysError } from '../exceptions/error-codes';

export interface ErrorBody {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

const DEFAULT_MESSAGES: Record<string, string> = {
  [SysError.BAD_REQUEST]: 'Yêu cầu không hợp lệ. Vui lòng thử lại.',
  [SysError.RATE_LIMITED]: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
  [SysError.INTERNAL]: 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
  [SysError.FORBIDDEN]: 'Bạn không có quyền thực hiện thao tác này.',
  [SysError.NOT_FOUND]: 'Không tìm thấy dữ liệu yêu cầu.',
  [SysError.VALIDATION]: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.',
  [SysError.INVALID_FILE]: 'Tệp tải lên không hợp lệ hoặc vượt quá 10 MB.',
  [SysError.CONFLICT]: 'Dữ liệu vừa được thay đổi bởi thao tác khác. Vui lòng tải lại và thử lại.',
  [AuthError.SESSION_EXPIRED]: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
};

/**
 * Turns every error into the standard envelope `{ code, message, details? }` (docs/design/api.md §1).
 * - BusinessException (already has a code) passes through unchanged.
 * - Framework HttpExceptions get a system code by HTTP status.
 * - Known Prisma errors become 409 / 404 instead of a 500.
 * - Anything else is logged and returned as ERR-SYS-04 without leaking internals.
 */
@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return;

    const { status, body } = this.toErrorResponse(exception);
    if (status >= 500) {
      this.logger.error(
        `${body.code}: ${exception instanceof Error ? exception.message : String(exception)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }
    response.status(status).json(body);
  }

  toErrorResponse(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return {
          status: HttpStatus.CONFLICT,
          body: {
            code: SysError.CONFLICT,
            message: DEFAULT_MESSAGES[SysError.CONFLICT],
            details: { target: exception.meta?.target },
          },
        };
      }
      if (exception.code === 'P2025') {
        return {
          status: HttpStatus.NOT_FOUND,
          body: {
            code: SysError.NOT_FOUND,
            message: DEFAULT_MESSAGES[SysError.NOT_FOUND],
          },
        };
      }
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        code: SysError.INTERNAL,
        message: DEFAULT_MESSAGES[SysError.INTERNAL],
      },
    };
  }

  private fromHttpException(exception: HttpException): {
    status: number;
    body: ErrorBody;
  } {
    const status = exception.getStatus();
    const res = exception.getResponse();

    if (typeof res === 'object' && res !== null && 'code' in res) {
      return { status, body: res as ErrorBody };
    }

    const rawMessage =
      typeof res === 'object' && res !== null && 'message' in res
        ? (res as { message: string | string[] }).message
        : exception.message;
    const fieldErrors = Array.isArray(rawMessage) ? rawMessage : null;

    // class-validator errors (array of messages) are 422 per the API contract.
    if (fieldErrors || status === HttpStatus.UNPROCESSABLE_ENTITY) {
      return {
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        body: {
          code: SysError.VALIDATION,
          message: DEFAULT_MESSAGES[SysError.VALIDATION],
          ...(fieldErrors ? { details: { errors: fieldErrors } } : {}),
        },
      };
    }
    if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
      return {
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        body: {
          code: SysError.INVALID_FILE,
          message: DEFAULT_MESSAGES[SysError.INVALID_FILE],
        },
      };
    }

    const code = codeForStatus(status);
    return { status, body: { code, message: DEFAULT_MESSAGES[code] } };
  }
}

function codeForStatus(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return SysError.BAD_REQUEST;
    case HttpStatus.UNAUTHORIZED:
      return AuthError.SESSION_EXPIRED;
    case HttpStatus.FORBIDDEN:
      return SysError.FORBIDDEN;
    case HttpStatus.NOT_FOUND:
    case HttpStatus.METHOD_NOT_ALLOWED:
      return SysError.NOT_FOUND;
    case HttpStatus.CONFLICT:
      return SysError.CONFLICT;
    case HttpStatus.TOO_MANY_REQUESTS:
      return SysError.RATE_LIMITED;
    default:
      return status >= 500 ? SysError.INTERNAL : SysError.BAD_REQUEST;
  }
}
