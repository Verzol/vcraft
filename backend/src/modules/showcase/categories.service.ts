import { HttpStatus, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { CategoryStatus, Prisma, ProductVisibility } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CreateCategoryDto, ListCategoriesQueryDto, UpdateCategoryDto } from './dto/category.dto';

const orderBy: Prisma.CategoryOrderByWithRelationInput[] = [
  { sortOrder: 'asc' },
  { name: 'asc' },
  { id: 'asc' },
];
const published = { visibility: ProductVisibility.PUBLISHED };

function invalidName() {
  return new BusinessException('ERR-UC12-01', 'Tên phân loại không hợp lệ hoặc đã tồn tại.');
}

function categoryName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.includes('\0') || Array.from(name).length > 100) throw invalidName();
  return name;
}

function handleWriteError(error: unknown): never {
  // The existing UNIQUE index on LOWER(name) also arbitrates concurrent requests.
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw invalidName();
  }
  throw error;
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  listPublic() {
    return this.prisma.category.findMany({ where: { status: CategoryStatus.PUBLISHED }, orderBy });
  }

  listAdmin({ page = 1, limit = 20 }: ListCategoriesQueryDto) {
    return this.prisma.$transaction(
      async (tx) => {
        const total = await tx.category.count();
        const rows = await tx.category.findMany({
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
          include: { _count: { select: { products: { where: published } } } },
        });
        return {
          items: rows.map(({ _count, ...category }) => ({
            ...category,
            productCount: _count.products,
          })),
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async create(dto: CreateCategoryDto) {
    const name = categoryName(dto.name);
    return this.prisma.category
      .create({ data: { name, status: CategoryStatus.PUBLISHED } })
      .catch(handleWriteError);
  }

  async update(id: string, dto: UpdateCategoryDto) {
    const data: Prisma.CategoryUpdateManyMutationInput = {};
    if (dto.name !== undefined) data.name = categoryName(dto.name);
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.status !== undefined) data.status = dto.status;
    if (!Object.keys(data).length) {
      throw new UnprocessableEntityException([
        'Cần cung cấp ít nhất một trường: name, sortOrder hoặc status.',
      ]);
    }

    return this.prisma
      .$transaction(async (tx) => {
        // BR-3: apply the published-product predicate to the write itself, never trust the UI count.
        const where: Prisma.CategoryWhereInput = { id };
        if (dto.status === CategoryStatus.HIDDEN) {
          // UC-09 publishes under a shared lock on this row. Wait for it in a statement of its own:
          // a write that waits by itself still judges the products as they were before the wait.
          await tx.$queryRaw`SELECT id FROM categories WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
          where.products = { none: published };
        }
        const result = await tx.category.updateMany({ where, data });
        const category = await tx.category.findUniqueOrThrow({ where: { id } });
        if (result.count === 0) {
          throw new BusinessException(
            'ERR-UC12-02',
            'Không thể ẩn vì phân loại còn sản phẩm đang hiển thị.',
            HttpStatus.CONFLICT,
          );
        }
        return category;
      })
      .catch(handleWriteError);
  }
}
