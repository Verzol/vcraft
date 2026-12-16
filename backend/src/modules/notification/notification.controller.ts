import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { ListNotificationsQueryDto } from './dto/list-notifications.dto';
import { NotificationService } from './notification.service';

/** `/me/notifications/*` (UC-29): signed-in Buyer, Artisan and Admin notification centre. */
@ApiTags('Notifications')
@ApiCookieAuth()
@Controller('me/notifications')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get('unread-count')
  @ApiOperation({ summary: 'Số thông báo chưa đọc của tài khoản đang đăng nhập (UC-29)' })
  @ApiOkResponse({ description: 'Số lượng thông báo chưa đọc `{ count }`' })
  unreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.unreadCount(user.id);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách thông báo phân trang cursor, mới nhất trước (UC-29)' })
  @ApiOkResponse({ description: 'Trang thông báo `{ items, nextCursor, hasMore }`' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListNotificationsQueryDto) {
    return this.notifications.list(user.id, query);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đánh dấu tất cả thông báo chưa đọc là đã đọc (UC-29 Alt-02)' })
  @ApiOkResponse({ description: 'Số lượng thông báo vừa chuyển sang đã đọc `{ updated }`' })
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markAllRead(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết một thông báo khi mở đường dẫn trực tiếp (UC-29 Alt-09)' })
  @ApiOkResponse({ description: 'Thông tin chi tiết một thông báo' })
  getById(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.notifications.getById(user.id, id);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đánh dấu một thông báo là đã đọc (idempotent, UC-29)' })
  @ApiOkResponse({ description: 'Thông báo sau khi đánh dấu đã đọc' })
  markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.notifications.markRead(user.id, id);
  }
}
