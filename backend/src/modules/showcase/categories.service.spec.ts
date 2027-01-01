import { HttpStatus, UnprocessableEntityException } from '@nestjs/common';
import { CategoryStatus, Prisma, ProductVisibility } from '@prisma/client';
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CategoriesService } from './categories.service';

const id = '79099119-4e32-48c7-9d9b-fe2edfbee382';
const category = { id, name: 'Giỏ và làn', status: CategoryStatus.PUBLISHED, sortOrder: 0 };
const invalid = { code: 'ERR-UC12-01', message: 'Tên phân loại không hợp lệ hoặc đã tồn tại.' };
const duplicate = new Prisma.PrismaClientKnownRequestError('Duplicate name', {
  code: 'P2002',
  clientVersion: 'test',
});

function setup() {
  const categories = {
    findMany: jest.fn().mockResolvedValue([]),
    findUniqueOrThrow: jest.fn().mockResolvedValue(category),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue(category),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const $queryRaw = jest.fn().mockResolvedValue([{ id }]);
  const tx = { category: categories, $queryRaw };
  const prisma = {
    category: categories,
    $transaction: jest.fn((operation: (client: typeof tx) => unknown) => operation(tx)),
  };
  return {
    categories,
    $queryRaw,
    service: new CategoriesService(prisma as unknown as PrismaService),
  };
}

describe('UC-12 categories', () => {
  it('returns published categories only, in a stable display order (AC-09)', async () => {
    const { service, categories } = setup();
    categories.findMany.mockResolvedValue([category]);
    expect(await service.listPublic()).toEqual([category]);
    expect(categories.findMany).toHaveBeenCalledWith({
      where: { status: 'PUBLISHED' },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
  });

  it('preserves the portal first page when the list is empty', async () => {
    const { service } = setup();
    expect(await service.listAdmin({})).toEqual({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 1,
    });
  });

  it('includes hidden categories and only counts published products in the admin list', async () => {
    const { service, categories } = setup();
    categories.findMany.mockResolvedValue([{ ...category, _count: { products: 5 } }]);
    categories.count.mockResolvedValue(21);
    expect(await service.listAdmin({ page: 2 })).toEqual({
      items: [{ ...category, productCount: 5 }],
      total: 21,
      page: 2,
      limit: 20,
      totalPages: 2,
    });
    expect(categories.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 20,
        include: {
          _count: { select: { products: { where: { visibility: ProductVisibility.PUBLISHED } } } },
        },
      }),
    );
    expect(categories.findMany.mock.calls[0][0].where).toBeUndefined();
  });

  it('trims the name and creates a published category (AC-01)', async () => {
    const { service, categories } = setup();
    await service.create({ name: '  Giỏ và làn  ' });
    expect(categories.create).toHaveBeenCalledWith({
      data: { name: category.name, status: 'PUBLISHED' },
    });
  });

  it.each(['', '    ', 'a'.repeat(101), 'A\u0000B', null, undefined, 10])(
    'rejects an invalid name before writing: %p',
    async (name) => {
      const { service, categories } = setup();
      await expect(service.create({ name: name as string })).rejects.toMatchObject(invalid);
      expect(categories.create).not.toHaveBeenCalled();
    },
  );

  it('accepts 100 Unicode characters', async () => {
    const { service, categories } = setup();
    const name = '🧺'.repeat(100);
    await service.create({ name });
    expect(categories.create).toHaveBeenCalledWith({ data: { name, status: 'PUBLISHED' } });
  });

  it('reports a case-insensitive unique index conflict even on concurrent creation (AC-02)', async () => {
    const { service, categories } = setup();
    categories.create.mockRejectedValue(duplicate);
    await expect(service.create({ name: 'giỏ và làn' })).rejects.toMatchObject(invalid);
  });

  it('renames and reorders in one operation without changing status (AC-03)', async () => {
    const { service, categories } = setup();
    await service.update(id, { name: '  Làn  ', sortOrder: 0 });
    expect(categories.updateMany).toHaveBeenCalledWith({
      where: { id },
      data: { name: 'Làn', sortOrder: 0 },
    });
  });

  it('rejects a blank or duplicate new name, including while hidden', async () => {
    const { service, categories } = setup();
    await expect(service.update(id, { name: '  ' })).rejects.toMatchObject(invalid);
    expect(categories.updateMany).not.toHaveBeenCalled();
    categories.updateMany.mockRejectedValue(duplicate);
    await expect(service.update(id, { name: 'GIỎ VÀ LÀN' })).rejects.toMatchObject(invalid);
  });

  it('checks published products in the conditional write, not a separate preflight (AC-04)', async () => {
    const { service, categories } = setup();
    await service.update(id, { status: 'HIDDEN' });
    expect(categories.updateMany).toHaveBeenCalledWith({
      where: { id, products: { none: { visibility: 'PUBLISHED' } } },
      data: { status: 'HIDDEN' },
    });
  });

  it('locks the category before the conditional hide, so a product being published is seen (BR-3)', async () => {
    const { service, categories, $queryRaw } = setup();
    await service.update(id, { status: 'HIDDEN' });
    expect($queryRaw.mock.calls[0][0].join('?')).toContain('FOR NO KEY UPDATE');
    expect($queryRaw.mock.calls[0][1]).toBe(id);
    expect($queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      categories.updateMany.mock.invocationCallOrder[0],
    );
  });

  it('returns ERR-UC12-02 on a blocked hide, without updating other fields (AC-05)', async () => {
    const { service, categories } = setup();
    categories.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.update(id, { status: 'HIDDEN', name: 'Làn' })).rejects.toMatchObject({
      code: 'ERR-UC12-02',
      status: HttpStatus.CONFLICT,
    });
    expect(categories.updateMany).toHaveBeenCalledTimes(1);
  });

  it('does not turn a missing category into ERR-UC12-02', async () => {
    const { service, categories } = setup();
    const missing = new Prisma.PrismaClientKnownRequestError('Not found', {
      code: 'P2025',
      clientVersion: 'test',
    });
    categories.updateMany.mockResolvedValue({ count: 0 });
    categories.findUniqueOrThrow.mockRejectedValue(missing);
    await expect(service.update(id, { status: 'HIDDEN' })).rejects.toBe(missing);
  });

  it('publishes again without deleting the old category or changing its relationships (AC-06, AC-08)', async () => {
    const { service, categories } = setup();
    expect(await service.update(id, { status: 'PUBLISHED' })).toEqual(category);
    expect(categories.updateMany).toHaveBeenCalledWith({
      where: { id },
      data: { status: 'PUBLISHED' },
    });
  });

  it('rejects a PATCH with no changes', async () => {
    const { service, categories } = setup();
    await expect(service.update(id, {})).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(categories.updateMany).not.toHaveBeenCalled();
  });

  it('returns validation details for an empty PATCH through the global filter', async () => {
    const { service } = setup();
    const filter = new GlobalHttpExceptionFilter();
    const response = await service
      .update(id, {})
      .catch((error: unknown) => filter.toErrorResponse(error));
    expect(response).toMatchObject({
      status: 422,
      body: {
        code: 'ERR-SYS-07',
        details: { errors: ['Cần cung cấp ít nhất một trường: name, sortOrder hoặc status.'] },
      },
    });
  });
});
