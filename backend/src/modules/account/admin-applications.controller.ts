import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionGroup } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAdminPermissions,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param.decorator';
import { AdminApplicationsService } from './admin-applications.service';
import { ApplicationDecisionDto, ListApplicationsQueryDto } from './dto/application-decision.dto';

/** `/admin/applications` (UC-02): moderators review seller applications. Trưởng BQL passes implicitly. */
@ApiTags('Moderation')
@ApiCookieAuth()
@RequireAdminPermissions(PermissionGroup.MODERATION_CATALOG)
@Controller('admin/applications')
export class AdminApplicationsController {
  constructor(private readonly applications: AdminApplicationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách hồ sơ bán hàng theo trạng thái, hồ sơ gửi sớm nhất trước (UC-02)',
  })
  list(@Query() query: ListApplicationsQueryDto) {
    return this.applications.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết hồ sơ, minh chứng riêng tư và lịch sử xử lý (UC-02)' })
  detail(@UuidParam('id') id: string) {
    return this.applications.detail(id);
  }

  @Post(':id/decisions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Duyệt, yêu cầu chỉnh sửa hoặc từ chối hẳn hồ sơ (UC-02)' })
  decide(
    @UuidParam('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ApplicationDecisionDto,
  ) {
    return this.applications.decide(id, user, dto);
  }
}
