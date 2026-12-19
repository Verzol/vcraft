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
import { CertificateVerification, PermissionGroup, ShopChangeStatus } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAdminPermissions,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param.decorator';
import { AdminCertificatesService } from './admin-certificates.service';
import { AdminShopChangesService } from './admin-shop-changes.service';
import {
  ListCertificatesQueryDto,
  ListShopChangesQueryDto,
  ShopChangeDecisionDto,
  VerifyCertificateDto,
} from './dto/moderation.dto';

/** `/admin/shop-changes` (UC-02 Alt-05): approve or reject workshop name and address changes. */
@ApiTags('Moderation')
@ApiCookieAuth()
@RequireAdminPermissions(PermissionGroup.MODERATION_CATALOG)
@Controller('admin/shop-changes')
export class AdminShopChangesController {
  constructor(private readonly changes: AdminShopChangesService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách yêu cầu đổi tên, địa chỉ xưởng (UC-02 Alt-05)' })
  list(@Query() query: ListShopChangesQueryDto) {
    return this.changes.list(query.status as ShopChangeStatus | undefined);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Thông tin hiện tại và đề nghị đặt cạnh nhau (UC-02 Alt-05)' })
  detail(@UuidParam('id') id: string) {
    return this.changes.detail(id);
  }

  @Post(':id/decisions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Duyệt hoặc từ chối yêu cầu đổi thông tin xưởng (UC-02 Alt-05)' })
  decide(
    @UuidParam('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ShopChangeDecisionDto,
  ) {
    return this.changes.decide(id, user, dto);
  }
}

/** `/admin/certificates` (UC-02 Alt-06): mark workshop certificates "BQL đã xác minh". */
@ApiTags('Moderation')
@ApiCookieAuth()
@RequireAdminPermissions(PermissionGroup.MODERATION_CATALOG)
@Controller('admin/certificates')
export class AdminCertificatesController {
  constructor(private readonly certificates: AdminCertificatesService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách chứng nhận của xưởng theo nhãn (UC-02 Alt-06)' })
  list(@Query() query: ListCertificatesQueryDto) {
    return this.certificates.list(query.verification as CertificateVerification | undefined);
  }

  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác minh chứng nhận, kiểm tra version chống sửa đồng thời' })
  verify(
    @UuidParam('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifyCertificateDto,
  ) {
    return this.certificates.verify(id, user, dto.version);
  }
}
