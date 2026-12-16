import {
  Body,
  Catch,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionGroup } from '@prisma/client';
import { Public, RequireAdminPermissions } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { AuthError } from '../../common/exceptions/error-codes';
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, ListCategoriesQueryDto, UpdateCategoryDto } from './dto/category.dto';

// UC-34 BR-4: keep the global grant checks, but surface UC-12's own denial code.
@Catch(BusinessException)
export class CategoryAccessFilter extends GlobalHttpExceptionFilter {
  override toErrorResponse(error: unknown) {
    if (
      error instanceof BusinessException &&
      (error.code === AuthError.NOT_AN_ADMIN || error.code === AuthError.ADMIN_PERMISSION_MISSING)
    ) {
      return {
        status: HttpStatus.FORBIDDEN,
        body: { code: 'ERR-UC12-03', message: 'Bạn không có quyền thực hiện thao tác này.' },
      };
    }
    return super.toErrorResponse(error);
  }
}

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Phân loại đang hiển thị (UC-12)' })
  list() {
    return this.categories.listPublic();
  }
}

@ApiTags('Categories')
@ApiCookieAuth()
@RequireAdminPermissions(PermissionGroup.MODERATION_CATALOG)
@UseFilters(CategoryAccessFilter)
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Phân loại và số sản phẩm đang hiển thị (UC-12)' })
  list(@Query() query: ListCategoriesQueryDto) {
    return this.categories.listAdmin(query);
  }

  @Post()
  @ApiOperation({ summary: 'Thêm phân loại (UC-12)' })
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Đổi tên, thứ tự hoặc trạng thái phân loại (UC-12)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto) {
    return this.categories.update(id, dto);
  }
}
