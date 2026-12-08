import type { Notification } from '../notification/notification';

export type DeliveryStatus = 'pending' | 'sent' | 'failed';

export type NotificationDelivery = {
  id: string;
  notificationId: string;
  channel: string;
  status: DeliveryStatus;
  attempts: number;
  nextAttemptAt: Date;
  sentAt: Date | null;
  createdAt: Date;
};

export type NotificationRecipient = {
  email: string;
  name: string;
};

export type ClaimedDelivery = {
  id: string;
  channel: string;
  attempts: number;
  notification: Notification;
  recipient: NotificationRecipient;
};

export type DeliveryOutcome =
  | { status: 'sent'; sentAt: Date }
  | { status: 'failed' }
  | { status: 'pending'; nextAttemptAt: Date };
