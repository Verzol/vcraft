import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiCookieAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  RequireIdempotencyKey,
} from '../../common/decorators/auth.decorators';
import { listProvinces } from './address-units';
import { CheckoutService } from './checkout.service';
import { CheckoutDto, CheckoutPreviewDto } from './dto/checkout.dto';
import { OrderPaymentService } from './order-payment.service';
import { toOrderView } from './order-view';

const orderIdPipe = new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

/** UC-31 checkout, payment retry and status. */
@ApiTags('Order')
@ApiCookieAuth()
@Controller()
export class CheckoutController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly payments: OrderPaymentService,
  ) {}

  @Public()
  @Get('address-units')
  @ApiOperation({ summary: 'Danh mục tỉnh/thành và phường/xã (2 cấp, từ 01/07/2025)' })
  addressUnits() {
    return { provinces: listProvinces() };
  }

  @Post('checkout/preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Kiểm tra món, giá, phương thức giao trước khi đặt (UC-31)' })
  preview(@CurrentUser() user: AuthenticatedUser, @Body() dto: CheckoutPreviewDto) {
    return this.checkout.preview(user, dto.productIds);
  }

  @Post('checkout')
  @RequireIdempotencyKey()
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Giữ hàng, chốt giá và tạo đơn mua hàng (UC-31)' })
  place(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckoutDto,
    @Req() req: { idempotencyKey: string },
  ) {
    return this.checkout.place(user, dto, req.idempotencyKey);
  }

  @Get('orders/:id')
  @ApiOperation({ summary: 'Chi tiết đơn mua hàng của Buyer (UC-31 kết quả, UC-32)' })
  async order(@CurrentUser() user: AuthenticatedUser, @Param('id', orderIdPipe) id: string) {
    return toOrderView(await this.payments.ownOrder(user.id, id));
  }

  @Post('orders/:id/payment-retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Thanh toán lại đơn Chờ thanh toán trong hạn 15 phút (UC-31 Alt-03)' })
  retry(@CurrentUser() user: AuthenticatedUser, @Param('id', orderIdPipe) id: string) {
    return this.payments.retry(user.id, id);
  }

  @Get('orders/:id/payment-status')
  @ApiOperation({ summary: 'Tra trạng thái thanh toán với cổng (UC-31 Alt-14)' })
  status(@CurrentUser() user: AuthenticatedUser, @Param('id', orderIdPipe) id: string) {
    return this.payments.status(user.id, id);
  }
}
