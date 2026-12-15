import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { SellerApplicationDto } from './dto/seller-application.dto';
import { SellerApplicationService } from './seller-application.service';

/** `/me/seller-applications` (UC-01): the buyer's own seller application, draft and submit. */
@ApiTags('Account')
@ApiCookieAuth()
@Controller('me/seller-applications')
export class SellerApplicationController {
  constructor(private readonly applications: SellerApplicationService) {}

  @Get()
  @ApiOperation({
    summary: 'Hồ sơ bán hàng hiện tại (kể cả bản nháp) và thông tin tài khoản (UC-01)',
  })
  current(@CurrentUser() user: AuthenticatedUser) {
    return this.applications.getCurrent(user);
  }

  @Put('draft')
  @ApiOperation({ summary: 'Lưu bản nháp hồ sơ bán hàng (UC-01 Alt-06)' })
  saveDraft(@CurrentUser() user: AuthenticatedUser, @Body() dto: SellerApplicationDto) {
    return this.applications.saveDraft(user, dto);
  }

  @Post()
  @ApiOperation({ summary: 'Gửi hoặc gửi lại hồ sơ bán hàng, phát NT-UC01-01/02 (UC-01)' })
  submit(@CurrentUser() user: AuthenticatedUser, @Body() dto: SellerApplicationDto) {
    return this.applications.submit(user, dto);
  }
}
