import { HttpStatus, ParseUUIDPipe, ValidationPipe } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { REQUIRE_SELLER_KEY } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { AuthError } from '../../common/exceptions/error-codes';
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter';
import {
  CreateLotDto,
  ListLotsQueryDto,
  LotQrQueryDto,
  LotStateDto,
  UpdateLotDto,
} from './dto/lot.dto';
import { qrDenied } from './lot-qr';
import { LotAccessFilter, LotsController } from './lots.controller';

describe('UC-14 and UC-16 request boundary', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  it.each(['detail', 'update', 'transition', 'qr'])(
    '%s validates the lot ID before dispatch',
    async (method) => {
      const args: Record<
        string,
        { data?: string; pipes: (ParseUUIDPipe | typeof ParseUUIDPipe)[] }
      > = Reflect.getMetadata(ROUTE_ARGS_METADATA, LotsController, method);
      const idPipe = Object.values(args).find((arg) => arg.data === 'id')?.pipes[0];
      if (!idPipe) throw new Error('Missing lot ID pipe');
      const validator = typeof idPipe === 'function' ? new idPipe() : idPipe;
      const metadata = { type: 'param' as const, data: 'id' };
      const valid = 'd42dcbf0-6a0e-4936-a20b-1e1a56a7806e';
      await expect(validator.transform(valid, metadata)).resolves.toBe(valid);
      const filter = new GlobalHttpExceptionFilter();
      const result = await validator
        .transform('not-a-uuid', metadata)
        .catch((error: unknown) => filter.toErrorResponse(error));
      expect(result).toMatchObject({
        status: 422,
        body: { code: 'ERR-SYS-07', details: { errors: ['id must be a UUID'] } },
      });
    },
  );
  it('requires a seller and maps role denials without remapping session expiry', () => {
    expect(Reflect.getMetadata(REQUIRE_SELLER_KEY, LotsController)).toBe(true);
    const filter = new LotAccessFilter();
    for (const code of [AuthError.NOT_A_SELLER, AuthError.APPLICATION_NOT_APPROVED]) {
      expect(
        filter.toErrorResponse(new BusinessException(code, '', HttpStatus.FORBIDDEN)),
      ).toMatchObject({ status: 403, body: { code: 'ERR-UC14-07' } });
    }
    expect(
      filter.toErrorResponse(
        new BusinessException(AuthError.SESSION_EXPIRED, '', HttpStatus.UNAUTHORIZED),
      ),
    ).toMatchObject({ status: 401, body: { code: AuthError.SESSION_EXPIRED } });
  });
  it('maps seller denials to UC-16 without turning session expiry into a 403', () => {
    const filter = new LotAccessFilter(qrDenied);
    for (const code of [AuthError.NOT_A_SELLER, AuthError.APPLICATION_NOT_APPROVED]) {
      expect(
        filter.toErrorResponse(new BusinessException(code, '', HttpStatus.FORBIDDEN)),
      ).toMatchObject({ status: 403, body: { code: 'ERR-UC16-04' } });
    }
    expect(
      filter.toErrorResponse(
        new BusinessException(AuthError.SESSION_EXPIRED, '', HttpStatus.UNAUTHORIZED),
      ),
    ).toMatchObject({ status: 401, body: { code: AuthError.SESSION_EXPIRED } });
  });
  it('rejects unknown QR actions and does not accept client-supplied shop or token', async () => {
    for (const query of [{ action: 'other' }, { shopId: 'external' }, { qrToken: 'override' }]) {
      await expect(
        pipe.transform(query, { type: 'query', metatype: LotQrQueryDto }),
      ).rejects.toThrow();
    }
  });
  it.each([
    'shopId',
    'code',
    'qrToken',
    'state',
    'everCompleted',
    'reopenedAt',
    'productId',
    'orderId',
  ])('forbids PATCH of %s', async (field) => {
    await expect(
      pipe.transform({ [field]: 'forbidden' }, { type: 'body', metatype: UpdateLotDto }),
    ).rejects.toThrow();
  });
  it('rejects invalid state, incoming code and malformed filters', async () => {
    await expect(
      pipe.transform({ state: 'INVALID' }, { type: 'body', metatype: LotStateDto }),
    ).rejects.toThrow();
    await expect(
      pipe.transform({ code: 'LO-2026-0001' }, { type: 'body', metatype: CreateLotDto }),
    ).rejects.toThrow();
    for (const query of [
      { page: '0' },
      { limit: '51' },
      { productId: 'abc' },
      { includeSources: '1' },
    ]) {
      await expect(
        pipe.transform(query, { type: 'query', metatype: ListLotsQueryDto }),
      ).rejects.toThrow();
    }
  });
});
