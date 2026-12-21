import { HttpStatus, ParseUUIDPipe, RequestMethod, ValidationPipe } from '@nestjs/common';
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
  ROUTE_ARGS_METADATA,
} from '@nestjs/common/constants';
import { REQUIRE_SELLER_KEY } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { AuthError } from '../../common/exceptions/error-codes';
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { CreateCorrectionDto, CreateStepDto, UpdateStepDto } from './dto/logbook.dto';
import { LogbookAccessFilter, LogbookController } from './logbook.controller';

describe('UC-15 request boundary', () => {
  it('requires the seller role and maps only seller denials to UC-15', () => {
    expect(Reflect.getMetadata(REQUIRE_SELLER_KEY, LogbookController)).toBe(true);
    const filter = new LogbookAccessFilter();
    for (const code of [AuthError.NOT_A_SELLER, AuthError.APPLICATION_NOT_APPROVED]) {
      expect(
        filter.toErrorResponse(new BusinessException(code, '', HttpStatus.FORBIDDEN)),
      ).toMatchObject({ status: 403, body: { code: 'ERR-UC15-06' } });
    }
    expect(
      filter.toErrorResponse(
        new BusinessException(AuthError.SESSION_EXPIRED, '', HttpStatus.UNAUTHORIZED),
      ),
    ).toMatchObject({ status: 401, body: { code: AuthError.SESSION_EXPIRED } });
  });

  it('exposes only the four documented writes, with no correction edit/delete', () => {
    expect(Reflect.getMetadata(PATH_METADATA, LogbookController)).toBe('seller/lots');
    const proto = LogbookController.prototype;
    const routes = Object.getOwnPropertyNames(proto)
      .filter((key) => key !== 'constructor')
      .map((key) => proto[key as keyof typeof proto])
      .map((method) => [
        Reflect.getMetadata(METHOD_METADATA, method),
        Reflect.getMetadata(PATH_METADATA, method),
      ]);
    expect(routes).toHaveLength(4);
    expect(routes).toEqual(
      expect.arrayContaining([
        [RequestMethod.POST, ':id/steps'],
        [RequestMethod.PATCH, ':id/steps/:stepId'],
        [RequestMethod.DELETE, ':id/steps/:stepId'],
        [RequestMethod.POST, ':id/corrections'],
      ]),
    );
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, proto.deleteStep)).toBe(204);
  });

  it.each(['createStep', 'updateStep', 'deleteStep', 'addCorrection'])(
    'checks every UUID on %s',
    async (method) => {
      const params: Record<string, { data: string; pipes: ParseUUIDPipe[] }> = Reflect.getMetadata(
        ROUTE_ARGS_METADATA,
        LogbookController,
        method,
      );
      for (const key of ['updateStep', 'deleteStep'].includes(method) ? ['id', 'stepId'] : ['id']) {
        const validator = Object.values(params).find((p) => p.data === key)!.pipes[0];
        const result = await validator
          .transform('bad', { type: 'param', data: key })
          .catch((error: unknown) => new GlobalHttpExceptionFilter().toErrorResponse(error));
        expect(result).toMatchObject({
          status: 422,
          body: { code: 'ERR-SYS-07', details: { errors: [key + ' must be a UUID'] } },
        });
      }
    },
  );

  it('never takes ownership, flags, timestamps, URLs or a correction stepId from a request', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    for (const metatype of [CreateStepDto, UpdateStepDto, CreateCorrectionDto]) {
      for (const field of [
        'shopId',
        'lotId',
        'stepId',
        'images',
        'isEdited',
        'createdAt',
        'everCompleted',
      ]) {
        await expect(
          pipe.transform({ [field]: 'ignored' }, { type: 'body', metatype }),
        ).rejects.toThrow();
      }
    }
  });
});
