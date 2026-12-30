import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  OptionalAuth,
  Public,
} from '../../common/decorators/auth.decorators';
import { ListShopsQueryDto, PageQueryDto } from './dto/list-shops.dto';
import { ShopsService } from './shops.service';

/** `/shops` (UC-08): public workshop list and shop page. */
@ApiTags('Showcase')
@Controller('shops')
export class ShopsController {
  constructor(private readonly shops: ShopsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Danh sách xưởng: tìm tên, lọc phân loại, đang đón khách (UC-08)' })
  list(@Query() query: ListShopsQueryDto) {
    return this.shops.list(query);
  }

  /** The session is read when present so the owner and admins can preview a shop that is not open yet (Alt-05, Alt-07). */
  @OptionalAuth()
  @Get(':slugOrId')
  @ApiOperation({
    summary: 'Trang gian hàng; chủ xưởng và Admin xem trước khi Đang chuẩn bị (UC-08)',
  })
  get(@Param('slugOrId') slugOrId: string, @CurrentUser() user: AuthenticatedUser | null) {
    return this.shops.get(slugOrId, user);
  }

  @OptionalAuth()
  @Get(':slugOrId/products')
  @ApiOperation({ summary: 'Sản phẩm đang Hiển thị của gian hàng, chia trang (UC-08)' })
  products(
    @Param('slugOrId') slugOrId: string,
    @Query() query: PageQueryDto,
    @CurrentUser() user: AuthenticatedUser | null,
  ) {
    return this.shops.products(slugOrId, user, query);
  }
}
