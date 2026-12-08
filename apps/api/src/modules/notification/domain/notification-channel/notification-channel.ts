import type { NotificationRecipient } from '../notification-delivery/notification-delivery';
import type { Notification } from '../notification/notification';

export abstract class NotificationChannel {
  abstract readonly name: string;
  abstract send(notification: Notification, recipient: NotificationRecipient): Promise<boolean>;
}
