import { Module } from '@nestjs/common';
import { DispatchPendingDeliveriesUseCase } from './application/use-cases/dispatch-pending-deliveries/dispatch-pending-deliveries.use-case';
import { ListNotificationsUseCase } from './application/use-cases/list-notifications/list-notifications.use-case';
import { MarkNotificationReadUseCase } from './application/use-cases/mark-notification-read/mark-notification-read.use-case';
import { NotifyUseCase } from './application/use-cases/notify/notify.use-case';
import { NotificationChannelRegistry } from './domain/notification-channel/notification-channel-registry';
import { NotificationDeliveryRepository } from './domain/notification-delivery/notification-delivery.repository';
import { NotificationRepository } from './domain/notification/notification.repository';
import { DefaultNotificationChannelRegistry } from './infrastructure/notification-channel/default-notification-channel-registry';
import { EmailNotificationChannel } from './infrastructure/notification-channel/email-notification-channel';
import { PrismaNotificationDeliveryRepository } from './infrastructure/notification-delivery/prisma-notification-delivery.repository';
import { PrismaNotificationRepository } from './infrastructure/notification/prisma-notification.repository';
import { NotificationCronController } from './presentation/http/notification-cron.controller';
import { NotificationController } from './presentation/http/notification.controller';

@Module({
  controllers: [NotificationController, NotificationCronController],
  providers: [
    EmailNotificationChannel,
    NotifyUseCase,
    DispatchPendingDeliveriesUseCase,
    MarkNotificationReadUseCase,
    ListNotificationsUseCase,
    { provide: NotificationRepository, useClass: PrismaNotificationRepository },
    { provide: NotificationDeliveryRepository, useClass: PrismaNotificationDeliveryRepository },
    { provide: NotificationChannelRegistry, useClass: DefaultNotificationChannelRegistry },
  ],
  exports: [NotifyUseCase, DispatchPendingDeliveriesUseCase, MarkNotificationReadUseCase, ListNotificationsUseCase],
})
export class NotificationModule {}
