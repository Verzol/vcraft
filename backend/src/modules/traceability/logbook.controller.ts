import {
  Body,
  Catch,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { CreateCorrectionDto, CreateStepDto, UpdateStepDto } from './dto/logbook.dto';
import { logbookDenied } from './logbook-rules';
import { LogbookService } from './logbook.service';

function uuid(field: string) {
  return new ParseUUIDPipe({
    exceptionFactory: () => new UnprocessableEntityException([field + ' must be a UUID']),
  });
}

@Catch(BusinessException)
export class LogbookAccessFilter extends GlobalHttpExceptionFilter {
  override toErrorResponse(error: unknown) {
    if (
      error instanceof BusinessException &&
      (error.code === AuthError.NOT_A_SELLER || error.code === AuthError.APPLICATION_NOT_APPROVED)
    )
      return super.toErrorResponse(logbookDenied());
    return super.toErrorResponse(error);
  }
}

@ApiTags('Lots')
@ApiCookieAuth()
@RequireSeller()
@UseFilters(LogbookAccessFilter)
@Controller('seller/lots')
export class LogbookController {
  constructor(private readonly logbook: LogbookService) {}

  @Post(':id/steps')
  @ApiOperation({ summary: 'Thêm mốc nhật ký sản xuất (UC-15)' })
  createStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', uuid('id')) id: string,
    @Body() dto: CreateStepDto,
  ) {
    return this.logbook.createStep(user, id, dto);
  }

  @Patch(':id/steps/:stepId')
  @ApiOperation({ summary: 'Sửa mốc nhật ký sản xuất (UC-15)' })
  updateStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', uuid('id')) id: string,
    @Param('stepId', uuid('stepId')) stepId: string,
    @Body() dto: UpdateStepDto,
  ) {
    return this.logbook.updateStep(user, id, stepId, dto);
  }

  @Delete(':id/steps/:stepId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa mốc nhật ký sản xuất (UC-15)' })
  deleteStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', uuid('id')) id: string,
    @Param('stepId', uuid('stepId')) stepId: string,
  ) {
    return this.logbook.deleteStep(user, id, stepId);
  }

  @Post(':id/corrections')
  @ApiOperation({ summary: 'Đăng ghi chú đính chính cho lô đã xuất xưởng (UC-15)' })
  addCorrection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', uuid('id')) id: string,
    @Body() dto: CreateCorrectionDto,
  ) {
    return this.logbook.addCorrection(user, id, dto);
  }
}
