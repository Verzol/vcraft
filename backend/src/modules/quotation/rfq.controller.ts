import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import {
  BuyerRfqQuery,
  CancelRfqDto,
  DeclineDto,
  EligibleShopsDto,
  ExtendRfqDto,
  InvitationQuery,
  SaveRfqDto,
  SubmitQuoteDto,
} from './dto/rfq.dto';
import { InvitationsService } from './invitations.service';
import { fail } from './rfq-errors';
import { RfqReadService } from './rfq-read.service';
import { RfqService } from './rfq.service';

const readId = new ParseUUIDPipe({ exceptionFactory: () => fail('21-01') });
const ownId = new ParseUUIDPipe({ exceptionFactory: () => fail('18-07') });
const invitationId = new ParseUUIDPipe({ exceptionFactory: () => fail('19-05') });

@ApiTags('Quotation')
@ApiCookieAuth()
@Controller('rfqs')
export class RfqController {
  constructor(
    private readonly rfqs: RfqService,
    private readonly reads: RfqReadService,
  ) {}

  @Get('eligible-shops')
  @ApiOperation({ summary: 'Danh sách xưởng đủ điều kiện nhận yêu cầu (UC-18)' })
  eligible(@CurrentUser() user: AuthenticatedUser, @Query() query: EligibleShopsDto) {
    return this.rfqs.eligible(user, query);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách yêu cầu báo giá của tôi (UC-21)' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: BuyerRfqQuery) {
    return this.reads.listBuyer(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết yêu cầu và so sánh báo giá (UC-20, UC-21)' })
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id', readId) id: string) {
    return this.reads.buyerDetail(user, id);
  }

  @Post()
  @ApiOperation({ summary: 'Tạo nháp hoặc gửi yêu cầu (UC-18)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveRfqDto) {
    return this.rfqs.save(user, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa hoặc gửi bản nháp (UC-18)' })
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ownId) id: string,
    @Body() dto: SaveRfqDto,
  ) {
    return this.rfqs.save(user, dto, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa bản nháp (UC-18)' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ownId) id: string) {
    return this.rfqs.remove(user, id);
  }

  @Post(':id/extend')
  @ApiOperation({ summary: 'Gia hạn phản hồi của yêu cầu gửi riêng (UC-18)' })
  extend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ownId) id: string,
    @Body() dto: ExtendRfqDto,
  ) {
    return this.rfqs.extend(user, id, dto.deadline);
  }

  @Post(':id/clone')
  @ApiOperation({ summary: 'Tạo bản nháp mới từ yêu cầu đã đóng (UC-18)' })
  clone(@CurrentUser() user: AuthenticatedUser, @Param('id', ownId) id: string) {
    return this.rfqs.clone(user, id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Hủy yêu cầu trước khi chấp nhận báo giá (UC-23)' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ exceptionFactory: () => fail('23-03') })) id: string,
    @Body() dto: CancelRfqDto,
  ) {
    return this.rfqs.cancel(user, id, dto.cancelReason);
  }
}

@ApiTags('Quotation')
@ApiCookieAuth()
@Controller()
export class InvitationsController {
  constructor(
    private readonly invitations: InvitationsService,
    private readonly reads: RfqReadService,
  ) {}

  // These endpoints require an authenticated artisan and its own invitation.
  // The services enforce both together to preserve UC-21's opaque 404 on reads.
  @Get('seller/invitations')
  @ApiOperation({ summary: 'Yêu cầu báo giá xưởng nhận được (UC-21)' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: InvitationQuery) {
    return this.reads.listSeller(user, query);
  }

  @Get('seller/invitations/:id')
  @ApiOperation({ summary: 'Chi tiết lời mời và báo giá của xưởng (UC-19, UC-21)' })
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id', readId) id: string) {
    return this.reads.sellerDetail(user, id);
  }

  @Post('seller/invitations/:id/quotes')
  @ApiOperation({ summary: 'Gửi hoặc cập nhật báo giá (UC-19)' })
  submit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', invitationId) id: string,
    @Body() dto: SubmitQuoteDto,
  ) {
    return this.invitations.submit(user, id, dto);
  }

  @Post('seller/invitations/:id/decline')
  @ApiOperation({ summary: 'Từ chối nhận yêu cầu (UC-19)' })
  decline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', invitationId) id: string,
    @Body() dto: DeclineDto,
  ) {
    return this.invitations.decline(user, id, dto);
  }

  @Post('seller/invitations/:id/decline-update')
  @ApiOperation({ summary: 'Từ chối cập nhật giá (UC-19)' })
  declineUpdate(@CurrentUser() user: AuthenticatedUser, @Param('id', invitationId) id: string) {
    return this.invitations.declineUpdate(user, id);
  }

  @Post('quotes/:id/request-update')
  @ApiOperation({ summary: 'Yêu cầu cập nhật giá đã hết hiệu lực (UC-20)' })
  requestUpdate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ exceptionFactory: () => fail('20-05') })) id: string,
  ) {
    return this.invitations.requestUpdate(user, id);
  }
}
