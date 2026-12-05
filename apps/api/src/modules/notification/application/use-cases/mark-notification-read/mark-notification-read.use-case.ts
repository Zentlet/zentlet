import { Injectable } from '@nestjs/common';
import { NotificationRepository } from '../../../domain/notification/notification.repository';
import type { MarkNotificationReadInput } from './mark-notification-read.input';

@Injectable()
export class MarkNotificationReadUseCase {
  constructor(private readonly notificationRepository: NotificationRepository) {}

  async execute(input: MarkNotificationReadInput): Promise<void> {
    await this.notificationRepository.markAllRead(input.userId, new Date());
  }
}
