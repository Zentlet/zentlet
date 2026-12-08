import { Module } from '@nestjs/common';

import { FeatureFlagModule } from '../feature-flag/feature-flag.module';
import { UserPreferenceModule } from '../user-preference/user-preference.module';
import { DispatchPendingDeliveriesUseCase } from './application/use-cases/dispatch-pending-deliveries/dispatch-pending-deliveries.use-case';
import { FindDedupeKeysUseCase } from './application/use-cases/find-dedupe-keys/find-dedupe-keys.use-case';
import { ListNotificationsUseCase } from './application/use-cases/list-notifications/list-notifications.use-case';
import { MarkNotificationReadUseCase } from './application/use-cases/mark-notification-read/mark-notification-read.use-case';
import { NotifyUseCase } from './application/use-cases/notify/notify.use-case';
import { NotificationChannelFlags } from './domain/notification-channel/notification-channel-flags';
import { NotificationChannelRegistry } from './domain/notification-channel/notification-channel-registry';
import { NotificationDeliveryRepository } from './domain/notification-delivery/notification-delivery.repository';
import { NotificationRepository } from './domain/notification/notification.repository';
import { DefaultNotificationChannelRegistry } from './infrastructure/notification-channel/default-notification-channel-registry';
import { EmailNotificationChannel } from './infrastructure/notification-channel/email-notification-channel';
import { FeatureFlagNotificationChannelFlags } from './infrastructure/notification-channel/feature-flag-notification-channel-flags';
import { PrismaNotificationDeliveryRepository } from './infrastructure/notification-delivery/prisma-notification-delivery.repository';
import { PrismaNotificationRepository } from './infrastructure/notification/prisma-notification.repository';
import { NotificationCronController } from './presentation/http/notification-cron.controller';
import { NotificationController } from './presentation/http/notification.controller';

@Module({
  imports: [FeatureFlagModule, UserPreferenceModule],
  controllers: [NotificationController, NotificationCronController],
  providers: [
    EmailNotificationChannel,
    NotifyUseCase,
    DispatchPendingDeliveriesUseCase,
    MarkNotificationReadUseCase,
    ListNotificationsUseCase,
    FindDedupeKeysUseCase,
    { provide: NotificationRepository, useClass: PrismaNotificationRepository },
    { provide: NotificationDeliveryRepository, useClass: PrismaNotificationDeliveryRepository },
    { provide: NotificationChannelRegistry, useClass: DefaultNotificationChannelRegistry },
    { provide: NotificationChannelFlags, useClass: FeatureFlagNotificationChannelFlags },
  ],
  exports: [NotifyUseCase, FindDedupeKeysUseCase, DispatchPendingDeliveriesUseCase, MarkNotificationReadUseCase, ListNotificationsUseCase],
})
export class NotificationModule {}
