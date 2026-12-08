import type { NotificationChannel } from './notification-channel';

export abstract class NotificationChannelRegistry {
  abstract isKnown(name: string): boolean;
  abstract get(name: string): NotificationChannel;
}
