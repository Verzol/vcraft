import { HttpStatus } from '@nestjs/common';
import { LotState } from '@prisma/client';
import { isUUID } from 'class-validator';
import { BusinessException } from '../../common/exceptions/business.exception';
import { CreateStepDto, UpdateStepDto } from './dto/logbook.dto';
import { dateOnly } from './lot-rules';

export function logbookDenied() {
  return new BusinessException(
    'ERR-UC15-06',
    'Bạn không có quyền thực hiện thao tác này.',
    HttpStatus.FORBIDDEN,
  );
}

function invalid(...errors: string[]) {
  return new BusinessException(
    'ERR-UC15-01',
    'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường báo lỗi.',
    HttpStatus.UNPROCESSABLE_ENTITY,
    { errors },
  );
}

export function missingImages() {
  return new BusinessException('ERR-UC15-02', 'Mỗi mốc cần ít nhất một ảnh minh chứng.');
}

export function invalidImages() {
  return new BusinessException(
    'ERR-UC15-03',
    'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB, tối đa 10 ảnh.',
  );
}

export function requireState(state: LotState, action: 'step' | 'correction') {
  if (action === 'correction') {
    if (state !== 'SHIPPED')
      throw new BusinessException(
        'ERR-UC15-07',
        'Ghi chú đính chính chỉ dành cho lô đã xuất xưởng. Với lô này, hãy sửa trực tiếp mốc sai và mở lại lô trước nếu lô đang Hoàn thành.',
        HttpStatus.CONFLICT,
      );
    return;
  }
  if (state === 'SHIPPED')
    throw new BusinessException(
      'ERR-UC15-08',
      'Lô đã xuất xưởng, không thêm, sửa hoặc xóa mốc. Hãy thêm ghi chú đính chính nếu cần đính chính.',
      HttpStatus.CONFLICT,
    );
  if (state === 'COMPLETED')
    throw new BusinessException(
      'ERR-UC15-04',
      'Lô đang ở trạng thái Hoàn thành, không thêm, sửa hoặc xóa mốc. Hãy mở lại lô để chỉnh sửa.',
      HttpStatus.CONFLICT,
    );
}

function requiredText(value: unknown, limit: number) {
  if (typeof value !== 'string') return;
  const text = value.trim();
  if (text && !text.includes('\0') && Array.from(text).length <= limit) return text;
}

export function correctionBody(value: unknown) {
  const text = requiredText(value, 1000);
  if (!text) throw invalid('body');
  return text;
}

function imageIds(value: unknown): string[] {
  if (value == null || (Array.isArray(value) && !value.length)) throw missingImages();
  if (!Array.isArray(value) || value.length > 10 || !value.every((id) => isUUID(id)))
    throw invalidImages();
  const ids = value.map((id: string) => id.toLowerCase());
  if (new Set(ids).size !== ids.length) throw invalidImages();
  return ids;
}

type StepInput = { stepDate: Date; title: string; body: string; imageIds: string[] };

export function stepFields(dto: CreateStepDto, startDate: Date, create: true): StepInput;
export function stepFields(dto: UpdateStepDto, startDate: Date, create: false): Partial<StepInput>;
export function stepFields(dto: UpdateStepDto, startDate: Date, create: boolean) {
  const data: Partial<StepInput> = {};
  const errors: string[] = [];
  if (create || dto.stepDate !== undefined) {
    const date = dateOnly(dto.stepDate);
    if (!date || date < startDate) errors.push('stepDate');
    else data.stepDate = date;
  }
  for (const field of ['title', 'body'] as const) {
    if (!create && dto[field] === undefined) continue;
    const text = requiredText(dto[field], field === 'title' ? 100 : 1000);
    if (!text) errors.push(field);
    else data[field] = text;
  }
  if (errors.length) throw invalid(...errors);
  if (create || dto.imageIds !== undefined) data.imageIds = imageIds(dto.imageIds);
  if (!Object.keys(data).length) throw invalid('stepDate', 'title', 'body', 'imageIds');
  return data;
}
