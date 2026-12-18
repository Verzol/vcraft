import {
  Body,
  Catch,
  Controller,
  Get,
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
import { CreateLotDto, ListLotsQueryDto, LotStateDto, UpdateLotDto } from './dto/lot.dto';
import { denied } from './lot-rules';
import { LotsService } from './lots.service';

const lotIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new UnprocessableEntityException(['id must be a UUID']),
});

@Catch(BusinessException)
export class LotAccessFilter extends GlobalHttpExceptionFilter {
  override toErrorResponse(error: unknown) {
    if (
      error instanceof BusinessException &&
      (error.code === AuthError.NOT_A_SELLER || error.code === AuthError.APPLICATION_NOT_APPROVED)
    )
      return super.toErrorResponse(denied());
    return super.toErrorResponse(error);
  }
}

function shop(user: AuthenticatedUser) {
  if (!user.shopId) throw denied();
  return user.shopId;
}

@ApiTags('Lots')
@ApiCookieAuth()
@RequireSeller()
@UseFilters(LotAccessFilter)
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
