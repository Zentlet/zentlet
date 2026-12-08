import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';

import type { User } from '../../../user/domain/user';
import { ListNotificationsUseCase } from '../../application/use-cases/list-notifications/list-notifications.use-case';
import { MarkNotificationReadUseCase } from '../../application/use-cases/mark-notification-read/mark-notification-read.use-case';
import { type NotificationFeedResponse, toNotificationResponse } from './notification.response';

@Controller('api/notification')
export class NotificationController {
  constructor(
    private readonly listNotifications: ListNotificationsUseCase,
    private readonly markNotificationRead: MarkNotificationReadUseCase,
  ) {}

  @Get()
  async getFeed(@CurrentUser() user: User): Promise<NotificationFeedResponse> {
    const feed = await this.listNotifications.execute({ userId: user.id });
    return { items: feed.items.map(toNotificationResponse), unreadCount: feed.unreadCount };
  }

  @Post('read')
  @HttpCode(204)
  async markAllRead(@CurrentUser() user: User): Promise<void> {
    await this.markNotificationRead.execute({ userId: user.id });
  }
}
