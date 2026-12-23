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
  Req,
} from '@nestjs/common';
import { ApiCookieAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireIdempotencyKey,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param.decorator';
import { OrderJournalService } from './order-journal.service';
import { fail } from './rfq-errors';
import { CustomOrdersService } from './custom-orders.service';
import {
  AcceptQuoteDto,
  CustomOrderTransitionDto,
  CustomOrdersQuery,
} from './dto/custom-orders.dto';

const readId = new ParseUUIDPipe({ exceptionFactory: () => fail('21-01') });
const acceptId = new ParseUUIDPipe({ exceptionFactory: () => fail('20-05') });
const progressId = new ParseUUIDPipe({ exceptionFactory: () => fail('22-04') });

@ApiTags('Quotation')
@ApiCookieAuth()
@Controller()
export class CustomOrdersController {
  constructor(
    private readonly orders: CustomOrdersService,
    private readonly journal: OrderJournalService,
  ) {}

  @Post('rfqs/:id/accept')
  @RequireIdempotencyKey()
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Chấp nhận một phiên bản báo giá, tạo đơn đặt riêng (UC-20)' })
  accept(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', acceptId) id: string,
    @Body() dto: AcceptQuoteDto,
    @Req() req: { idempotencyKey: string },
  ) {
    return this.orders.accept(user, id, dto, req.idempotencyKey);
  }

  @Get('custom-orders')
  @ApiOperation({ summary: 'Danh sách đơn đặt riêng của người mua hoặc xưởng (UC-21)' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: CustomOrdersQuery) {
    return this.orders.list(user, query);
  }

  @Get('custom-orders/:id')
  @ApiOperation({ summary: 'Chi tiết đơn đặt riêng và lịch sử trạng thái (UC-21)' })
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id', readId) id: string) {
    return this.orders.detail(user, id);
  }

  @Get('custom-orders/:id/lots')
  @ApiOperation({ summary: 'Nhật ký sản xuất của đơn đặt riêng dành cho chủ đơn (UC-24)' })
  lots(@CurrentUser() user: AuthenticatedUser, @UuidParam('id') id: string) {
    return this.journal.read(user, id);
  }

  @Post('custom-orders/:id/deposit-retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Thanh toán lại tiền cọc trong hạn (UC-20 Alt-06)' })
  retry(@CurrentUser() user: AuthenticatedUser, @Param('id', acceptId) id: string) {
    return this.orders.retryDeposit(user, id);
  }

  @Get('custom-orders/:id/deposit-status')
  @ApiOperation({ summary: 'Tra kết quả đặt cọc với cổng, trả chi tiết đơn (UC-20 Alt-06)' })
  depositStatus(@CurrentUser() user: AuthenticatedUser, @Param('id', readId) id: string) {
    return this.orders.depositStatus(user, id);
  }

  @Post('custom-orders/:id/transitions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cập nhật sản xuất, giao hàng hoặc xác nhận đã nhận (UC-22)' })
  transition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', progressId) id: string,
    @Body() dto: CustomOrderTransitionDto,
  ) {
    return this.orders.transition(user, id, dto);
  }

  @Post('custom-orders/:id/collect-balance')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác nhận xưởng đã thu phần còn lại (UC-22)' })
  collect(@CurrentUser() user: AuthenticatedUser, @Param('id', progressId) id: string) {
    return this.orders.collectBalance(user, id);
  }
}
