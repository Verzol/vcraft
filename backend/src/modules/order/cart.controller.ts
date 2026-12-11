import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { CartService } from './cart.service';
import { AddCartItemDto, GuestCartDto, SetCartQuantityDto } from './dto/cart.dto';

const productIdPipe = new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

/** UC-30 cart. Every write returns the whole cart so the page updates without reloading (BR-8). */
@ApiTags('Order')
@ApiCookieAuth()
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  @ApiOperation({ summary: 'Giỏ hàng nhóm theo xưởng và nhóm Không khả dụng (UC-30)' })
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.cart.get(user);
  }

  @Public()
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Tính giỏ trên trình duyệt của Guest theo giá và tồn hiện tại (UC-30)' })
  preview(@Body() dto: GuestCartDto) {
    return this.cart.preview(dto.items);
  }

  @Post('items')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cộng thêm sản phẩm vào giỏ (UC-30)' })
  add(@CurrentUser() user: AuthenticatedUser, @Body() dto: AddCartItemDto) {
    return this.cart.add(user, dto.productId, dto.quantity);
  }

  @Put('items/:productId')
  @ApiOperation({ summary: 'Đặt lại số lượng của món trong giỏ (UC-30)' })
  setQuantity(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', productIdPipe) productId: string,
    @Body() dto: SetCartQuantityDto,
  ) {
    return this.cart.setQuantity(user, productId, dto.quantity);
  }

  @Delete('items/:productId')
  @ApiOperation({ summary: 'Xóa món khỏi giỏ (UC-30)' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', productIdPipe) productId: string,
  ) {
    return this.cart.remove(user, productId);
  }

  @Post('merge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gộp giỏ Guest vào giỏ tài khoản khi đăng nhập (UC-30 Alt-01)' })
  merge(@CurrentUser() user: AuthenticatedUser, @Body() dto: GuestCartDto) {
    return this.cart.merge(user, dto.items);
  }
}
