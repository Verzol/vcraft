import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { CustomOrderCancelService } from './custom-order-cancel.service';
import {
  CancelOrderDto,
  CancelRequestDto,
  ListOrdersQuery,
  OrderTransitionDto,
  ResolveCancelRequestDto,
} from './dto/order.dto';
import { OrderCancelService } from './order-cancel.service';
import { OrderManagementService } from './order-management.service';

/** ERR-UC32-05 for a malformed id too, so the response never tells whether an order exists. */
const orderIdPipe = new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

/**
 * UC-32, UC-33: ready orders for their buyer (Đơn mua của tôi) and workshop (Đơn bán hàng), and
 * cancels of both kinds of order. Custom orders are read through `/custom-orders`.
 */
@ApiTags('Order')
@ApiCookieAuth()
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrderManagementService,
    private readonly cancels: OrderCancelService,
    private readonly customCancels: CustomOrderCancelService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách đơn mua hàng của Buyer hoặc của xưởng (UC-32)' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListOrdersQuery) {
    return this.orders.list(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết đơn mua hàng cho Buyer hoặc xưởng của đơn (UC-31, UC-32)' })
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id', orderIdPipe) id: string) {
    return this.orders.detail(user, id);
  }

  @Post(':id/transitions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác nhận, từ chối, giao, đã giao, đã nhận hàng (UC-32)' })
  transition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', orderIdPipe) id: string,
    @Body() dto: OrderTransitionDto,
  ) {
    return this.orders.transition(user, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Người mua hoặc xưởng hủy đơn mua hàng hoặc đơn đặt riêng (UC-33)' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', orderIdPipe) id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.cancels.cancel(user, id, dto);
  }

  @Post(':id/cancel-requests')
  @ApiOperation({ summary: 'Người mua gửi yêu cầu hủy đơn đang sản xuất (UC-33 Alt-04)' })
  requestCancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', orderIdPipe) id: string,
    @Body() dto: CancelRequestDto,
  ) {
    return this.customCancels.request(user, id, dto);
  }

  @Post(':id/cancel-requests/:reqId/withdraw')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Người mua rút yêu cầu hủy (UC-33 Alt-11)' })
  withdrawCancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', orderIdPipe) id: string,
    @Param('reqId', orderIdPipe) reqId: string,
  ) {
    return this.customCancels.withdraw(user, id, reqId);
  }

  @Post(':id/cancel-requests/:reqId/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xưởng đồng ý hoặc từ chối yêu cầu hủy (UC-33 Alt-05, Alt-06)' })
  resolveCancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', orderIdPipe) id: string,
    @Param('reqId', orderIdPipe) reqId: string,
    @Body() dto: ResolveCancelRequestDto,
  ) {
    return this.customCancels.resolve(user, id, reqId, dto);
  }
}
