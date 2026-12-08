import { Injectable } from '@nestjs/common';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { NotificationChannelFlags } from '../../../domain/notification-channel/notification-channel-flags';
import { NotificationDeliveryRepository } from '../../../domain/notification-delivery/notification-delivery.repository';
import { NotificationRepository } from '../../../domain/notification/notification.repository';
import { CHANNELS_BY_TYPE } from '../../rules/notification-channels.rules';
import { DispatchPendingDeliveriesUseCase } from '../dispatch-pending-deliveries/dispatch-pending-deliveries.use-case';
import type { NotifyInput } from './notify.input';
import type { NotifyOutput } from './notify.output';

@Injectable()
export class NotifyUseCase {
  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly deliveryRepository: NotificationDeliveryRepository,
    private readonly channelFlags: NotificationChannelFlags,
    private readonly deliveryDispatcher: DispatchPendingDeliveriesUseCase,
    private readonly logger: Logger,
  ) {}

  async execute(input: NotifyInput): Promise<NotifyOutput> {
    const channels = await this.enabledChannels(input.userId, CHANNELS_BY_TYPE[input.type]);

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

    const deliveryIds = await this.deliveryRepository.createPending(notification.id, channels);
    this.logger.info({ type: input.type, channels }, 'notification.created');
    await this.deliveryDispatcher.dispatch(deliveryIds);

    return { status: 'created', notificationId: notification.id, deliveryIds };
  }

  private async enabledChannels(userId: string, candidates: string[]): Promise<string[]> {
    const isEnabled = await Promise.all(candidates.map((channel) => this.channelFlags.isEnabled(userId, channel)));
    return candidates.filter((_, index) => isEnabled[index]);
  }
}
