import {
  Body,
  Catch,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UnprocessableEntityException,
  UseFilters,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireSeller,
} from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { AuthError } from '../../common/exceptions/error-codes';
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter';
import {
  CreateLotDto,
  ListLotsQueryDto,
  LotQrQueryDto,
  LotStateDto,
  UpdateLotDto,
} from './dto/lot.dto';
import { qrDenied } from './lot-qr';
import { denied } from './lot-rules';
import { LotsService } from './lots.service';

const lotIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new UnprocessableEntityException(['id must be a UUID']),
});

@Catch(BusinessException)
export class LotAccessFilter extends GlobalHttpExceptionFilter {
  constructor(private readonly forbidden = denied) {
    super();
  }

  override toErrorResponse(error: unknown) {
    if (
      error instanceof BusinessException &&
      (error.code === AuthError.NOT_A_SELLER || error.code === AuthError.APPLICATION_NOT_APPROVED)
    )
      return super.toErrorResponse(this.forbidden());
    return super.toErrorResponse(error);
  }
}

function shop(user: AuthenticatedUser, forbidden = denied) {
  if (!user.shopId) throw forbidden();
  return user.shopId;
}

@ApiTags('Lots')
@ApiCookieAuth()
@RequireSeller()
@UseFilters(new LotAccessFilter())
@Controller('seller/lots')
export class LotsController {
  constructor(private readonly lots: LotsService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách lô của xưởng (UC-14)' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListLotsQueryDto) {
    return this.lots.list(shop(user), query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Thông tin, mã QR và nhật ký của lô (UC-14)' })
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id', lotIdPipe) id: string) {
    return this.lots.detail(shop(user), id);
  }

  @Get(':id/qr')
  @Header('Cache-Control', 'private, no-store')
  @UseFilters(new LotAccessFilter(qrDenied))
  @ApiOperation({ summary: 'Xem, tải hoặc in mã QR của lô (UC-16)' })
  qr(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', lotIdPipe) id: string,
    @Query() query: LotQrQueryDto,
  ) {
    return this.lots.qr(shop(user, qrDenied), id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Tạo lô và sinh mã QR (UC-14)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLotDto) {
    return this.lots.create(shop(user), dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa thông tin lô đang thực hiện (UC-14)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', lotIdPipe) id: string,
    @Body() dto: UpdateLotDto,
  ) {
    return this.lots.update(shop(user), id, dto);
  }

  @Post(':id/state')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hoàn thành, mở lại hoặc xuất xưởng lô (UC-14)' })
  transition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', lotIdPipe) id: string,
    @Body() dto: LotStateDto,
  ) {
    return this.lots.transition(shop(user), id, dto.state);
  }
}
