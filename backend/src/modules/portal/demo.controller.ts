import { Body, Controller, Get, HttpCode, HttpStatus, Param, Put, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireSuperAdmin,
} from '../../common/decorators/auth.decorators';
import { DemoService } from './demo.service';
import { SetDemoModeDto } from './dto/demo.dto';

/** /admin/demo/* — skips the waiting time of one order while the SUPER_ADMIN has demo mode on. */
@ApiTags('Portal')
@ApiCookieAuth()
@RequireSuperAdmin()
@Controller('admin/demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Get()
  @ApiOperation({ summary: 'Chế độ demo đang bật hay tắt' })
  status(@CurrentUser() actor: AuthenticatedUser) {
    return this.demo.status(actor.id);
  }

  @Put()
  @ApiOperation({ summary: 'Bật hoặc tắt chế độ demo; tự tắt sau 4 giờ' })
  setEnabled(@CurrentUser() actor: AuthenticatedUser, @Body() dto: SetDemoModeDto) {
    return this.demo.setEnabled(actor.id, dto.enabled);
  }

  @Get('orders/:code')
  @ApiOperation({ summary: 'Trạng thái và hạn đang chờ của một đơn' })
  find(@Param('code') code: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.demo.find(code, actor.id);
  }

  @Post('orders/:code/fast-forward')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Tua đơn đến hạn rồi chạy tác vụ nền tương ứng' })
  fastForward(@Param('code') code: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.demo.fastForward(code, actor.id);
  }
}
