import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireSuperAdmin,
} from '../../common/decorators/auth.decorators';
import { AdminAccountsService } from './admin-accounts.service';
import {
  CreateAdminDto,
  ListAdminsQueryDto,
  LockAdminDto,
  ResetAdminPasswordDto,
  UpdateAdminDto,
} from './dto/admin-account.dto';

/** /admin/admins/* — UC-34: Super Admin management of admin accounts and permission groups. */
@ApiTags('Portal')
@ApiCookieAuth()
@RequireSuperAdmin()
@Controller('admin/admins')
export class AdminAccountsController {
  constructor(private readonly admins: AdminAccountsService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách tài khoản quản trị viên và nhóm quyền' })
  @ApiOkResponse({ description: 'Danh sách tài khoản quản trị, mới tạo trước' })
  list(@Query() query: ListAdminsQueryDto) {
    return this.admins.list(query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Tạo tài khoản quản trị viên mới kèm nhóm quyền' })
  @ApiCreatedResponse({ description: 'Tài khoản quản trị viên mới' })
  create(@CurrentUser() actor: AuthenticatedUser, @Body() dto: CreateAdminDto) {
    return this.admins.create(actor.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật thông tin và nhóm quyền quản trị viên' })
  @ApiOkResponse({ description: 'Tài khoản quản trị viên đã cập nhật' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateAdminDto,
  ) {
    return this.admins.update(id, actor.id, dto);
  }

  @Post(':id/lock')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Khóa hoặc mở khóa tài khoản quản trị viên' })
  @ApiOkResponse({ description: 'Tài khoản quản trị viên sau khi đổi trạng thái' })
  lock(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: LockAdminDto,
  ) {
    return this.admins.setLockStatus(id, actor.id, dto.status, dto.reason, dto.actorPassword);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đặt lại mật khẩu quản trị viên và thu hồi toàn bộ phiên' })
  @ApiOkResponse({ description: 'Kết quả đặt lại mật khẩu và số phiên bị thu hồi' })
  resetPassword(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: ResetAdminPasswordDto,
  ) {
    return this.admins.resetPassword(id, actor.id, dto.password, dto.actorPassword);
  }
}
