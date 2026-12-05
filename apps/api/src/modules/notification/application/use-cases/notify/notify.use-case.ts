import { Injectable } from '@nestjs/common';
import { NotificationDeliveryRepository } from '../../../domain/notification-delivery/notification-delivery.repository';
import { NotificationRepository } from '../../../domain/notification/notification.repository';
import type { NotifyInput } from './notify.input';
import type { NotifyOutput } from './notify.output';

@Injectable()
export class NotifyUseCase {
  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly deliveryRepository: NotificationDeliveryRepository,
  ) {}

  async execute(input: NotifyInput): Promise<NotifyOutput> {
    const notification = await this.notificationRepository.create({
      userId: input.userId,
      type: input.type,
      data: input.data,
      dedupeKey: input.dedupeKey,
    });
    const alreadyNotified = notification === 'duplicate';
    if (alreadyNotified) {
      return { status: 'duplicate' };
    }

    const deliveryIds = await this.deliveryRepository.createPending(notification.id, input.channels);
    return { status: 'created', notificationId: notification.id, deliveryIds };
  }
}
