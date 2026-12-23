import { HttpStatus } from '@nestjs/common';
import { LotState } from '@prisma/client';
import QRCode from 'qrcode';
import { BusinessException } from '../../common/exceptions/business.exception';
import { LotQrQueryDto } from './dto/lot.dto';

export function qrDenied() {
  return new BusinessException(
    'ERR-UC16-04',
    'Bạn không có quyền xem lô này.',
    HttpStatus.FORBIDDEN,
  );
}

export function canExportQr(state: LotState) {
  return state === 'COMPLETED' || state === 'SHIPPED';
}

export function checkQrAction(state: LotState, { action = 'view', count }: LotQrQueryDto) {
  if (action !== 'view' && !canExportQr(state))
    throw new BusinessException(
      'ERR-UC16-01',
      'Chưa thể tải hoặc in QR. Hãy đánh dấu lô Hoàn thành trước.',
      HttpStatus.CONFLICT,
    );
  if (action !== 'print' && count === undefined) return;
  if (action === 'print' && typeof count === 'string' && /^\d+$/.test(count)) {
    const value = Number(count);
    if (value >= 1 && value <= 1000) return value;
  }
  throw new BusinessException(
    'ERR-UC16-02',
    'Số tem phải là số nguyên từ 1 đến 1000.',
    HttpStatus.UNPROCESSABLE_ENTITY,
    { errors: ['count'] },
  );
}

export function encodeQr(url: string) {
  return QRCode.toDataURL(url, {
    type: 'image/png',
    errorCorrectionLevel: 'M',
    width: 320,
    margin: 4,
  });
}
