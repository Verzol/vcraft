import { HttpStatus } from '@nestjs/common';
import { LotState, Prisma } from '@prisma/client';
import { isUUID } from 'class-validator';
import { BusinessException } from '../../common/exceptions/business.exception';
import { CreateLotDto, UpdateLotDto } from './dto/lot.dto';

export function todayInVietnam() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
}

export function denied() {
  return new BusinessException(
    'ERR-UC14-07',
    'Bạn không có quyền thực hiện thao tác này.',
    HttpStatus.FORBIDDEN,
  );
}

export function invalid(...fields: string[]) {
  return new BusinessException(
    'ERR-UC14-01',
    'Thông tin lô chưa hợp lệ. Vui lòng kiểm tra các trường báo lỗi.',
    HttpStatus.UNPROCESSABLE_ENTITY,
    { errors: fields },
  );
}

export function badSource() {
  return new BusinessException(
    'ERR-UC14-02',
    'Không thể tạo lô cho sản phẩm hoặc đơn này. Đơn đặt riêng chỉ tạo lô được khi đang sản xuất.',
  );
}

export function requireEditable(state: LotState) {
  if (state === 'SHIPPED') {
    throw new BusinessException(
      'ERR-UC14-05',
      'Lô đã xuất xưởng, không mở lại hoặc sửa thông tin lô. Hãy thêm ghi chú đính chính nếu cần đính chính.',
      HttpStatus.CONFLICT,
    );
  }
  if (state === 'COMPLETED') {
    throw new BusinessException(
      'ERR-UC14-04',
      'Lô đang ở trạng thái Hoàn thành, không sửa thông tin lô. Hãy mở lại lô để chỉnh sửa.',
      HttpStatus.CONFLICT,
    );
  }
}

export function dateOnly(value: unknown): Date | undefined {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith('0000') ||
    value > todayInVietnam()
  )
    return;
  const date = new Date(value);
  if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value) return date;
}

type Fields = Pick<
  Prisma.LotUncheckedCreateInput,
  'name' | 'startDate' | 'quantity' | 'description' | 'listOnProduct'
>;

function fields(dto: UpdateLotDto, create: boolean) {
  const data: Partial<Fields> = {};
  const errors: string[] = [];
  if (create || dto.name !== undefined) {
    const name = typeof dto.name === 'string' ? dto.name.trim() : '';
    if (!name || name.includes('\0') || Array.from(name).length > 150) errors.push('name');
    else data.name = name;
  }
  if (create || dto.quantity !== undefined) {
    const n = dto.quantity;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 2147483647)
      errors.push('quantity');
    else data.quantity = n;
  }
  if (create || dto.startDate !== undefined) {
    const date = dateOnly(dto.startDate);
    if (!date) errors.push('startDate');
    else data.startDate = date;
  }
  if (dto.description !== undefined) {
    const text = dto.description;
    if (
      text !== null &&
      (typeof text !== 'string' || text.includes('\0') || Array.from(text.trim()).length > 1000)
    )
      errors.push('description');
    else data.description = text?.trim() || null;
  }
  if (dto.categoryId !== undefined && !isUUID(dto.categoryId)) errors.push('categoryId');
  if (dto.listOnProduct !== undefined) {
    if (create || typeof dto.listOnProduct !== 'boolean') errors.push('listOnProduct');
    else data.listOnProduct = dto.listOnProduct;
  }
  if (errors.length) throw invalid(...errors);
  return data;
}

export function createFields(dto: CreateLotDto) {
  const data = fields(dto, true);
  const hasProduct = dto.productId !== undefined;
  if (hasProduct === (dto.orderId !== undefined)) throw invalid('productId', 'orderId');
  if (hasProduct && !isUUID(dto.productId)) throw invalid('productId');
  if (!hasProduct && !isUUID(dto.orderId)) throw invalid('orderId');
  if (hasProduct ? dto.categoryId !== undefined : !dto.categoryId) throw invalid('categoryId');
  return data as Fields;
}

export function patchFields(dto: UpdateLotDto) {
  const data = fields(dto, false);
  if (!Object.keys(data).length && dto.categoryId === undefined)
    throw invalid('name', 'quantity', 'startDate', 'description', 'categoryId', 'listOnProduct');
  return data;
}

// Every lot, step and correction write must check state after taking this same lock.
export async function lockLot(
  tx: Prisma.TransactionClient,
  shopId: string,
  id: string,
  onDenied = denied,
) {
  const [lot] = await tx.$queryRaw<
    {
      id: string;
      state: LotState;
      productId: string | null;
      categoryId: string;
      startDate: Date;
      everCompleted: boolean;
    }[]
  >`
    SELECT id, state::text AS state, product_id AS "productId", category_id AS "categoryId",
           start_date AS "startDate", ever_completed AS "everCompleted"
    FROM lots WHERE id = ${id}::uuid AND shop_id = ${shopId}::uuid FOR UPDATE
  `;
  if (!lot) throw onDenied();
  return lot;
}

export async function publishedCategory(tx: Prisma.TransactionClient, id: string) {
  const [found] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM categories WHERE id = ${id}::uuid AND status = 'PUBLISHED' FOR SHARE
  `;
  if (!found)
    throw new BusinessException(
      'ERR-UC14-08',
      'Chưa có phân loại phù hợp để chọn. Vui lòng chọn phân loại gần nhất hoặc liên hệ BQL để thêm phân loại.',
    );
  return found.id;
}

// Compare numeric suffixes so that 10000 cannot sort before 9999.
export async function nextLotCode(tx: Prisma.TransactionClient) {
  const year = todayInVietnam().slice(0, 4);
  const prefix = `LO-${year}-`;
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`lot-code:${year}`}))`;
  const [row] = await tx.$queryRaw<{ last: bigint }[]>`
    SELECT COALESCE(MAX(substring(code FROM 9)::bigint),0) AS last
    FROM lots WHERE code LIKE ${prefix + '%'} AND code ~ '^LO-[0-9]{4}-[0-9]+$'
  `;
  return prefix + String(row.last + 1n).padStart(4, '0');
}
