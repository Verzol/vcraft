import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireSeller,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param.decorator';
import {
  CreateProductDto,
  ListSellerProductsQueryDto,
  UpdateProductDto,
} from './dto/seller-product.dto';
import { SellerProductsService } from './seller-products.service';

/** `/seller/products` (UC-09): the artisan's own products. */
@ApiTags('Showcase')
@ApiCookieAuth()
@RequireSeller()
@Controller('seller/products')
export class SellerProductsController {
  constructor(private readonly products: SellerProductsService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách sản phẩm của xưởng, lọc trạng thái và tìm theo tên (UC-09)' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListSellerProductsQueryDto) {
    return this.products.list(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết sản phẩm để chỉnh sửa (UC-09)' })
  get(@CurrentUser() user: AuthenticatedUser, @UuidParam('id') id: string) {
    return this.products.get(user, id);
  }

  @Post()
  @ApiOperation({ summary: 'Tạo sản phẩm Nháp hoặc Hiển thị (UC-09)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateProductDto) {
    return this.products.create(user, dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Sửa, đổi loại, cập nhật tồn kho, Cho hiển thị, Ẩn, Hiển thị lại (UC-09)',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @UuidParam('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xóa sản phẩm Nháp chưa có lô (UC-09 Alt-07)' })
  remove(@CurrentUser() user: AuthenticatedUser, @UuidParam('id') id: string): Promise<void> {
    return this.products.remove(user, id);
  }
}
