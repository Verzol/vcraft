import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireSeller,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param.decorator';
import { ShopChangeRequestDto } from './dto/shop-change-request.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { SellerShopService } from './seller-shop.service';

/** `/seller/shop` (UC-07): the artisan's own shop profile. */
@ApiTags('Showcase')
@ApiCookieAuth()
@RequireSeller()
@Controller('seller/shop')
export class SellerShopController {
  constructor(private readonly shops: SellerShopService) {}

  @Get()
  @ApiOperation({
    summary: 'Thông tin gian hàng, chứng nhận, phương thức giao và yêu cầu đổi đang chờ (UC-07)',
  })
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.shops.get(user);
  }

  @Patch()
  @ApiOperation({
    summary: 'Cập nhật câu chuyện, SĐT công khai, ảnh, chứng nhận, phương thức giao (UC-07)',
  })
  update(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateShopDto) {
    return this.shops.update(user, dto);
  }

  @Post('change-requests')
  @ApiOperation({
    summary: 'Gửi yêu cầu đổi tên hoặc địa chỉ kèm ghim đề nghị, phát NT-UC07-01 (UC-07 Alt-03)',
  })
  requestChange(@CurrentUser() user: AuthenticatedUser, @Body() dto: ShopChangeRequestDto) {
    return this.shops.requestChange(user, dto);
  }

  @Post('change-requests/:id/acknowledge')
  @ApiOperation({
    summary:
      'Ẩn thông báo yêu cầu đổi tên hoặc địa chỉ bị từ chối trên mọi thiết bị (UC-07 Alt-08)',
  })
  acknowledgeChange(@CurrentUser() user: AuthenticatedUser, @UuidParam('id') id: string) {
    return this.shops.acknowledgeChange(user, id);
  }
}
