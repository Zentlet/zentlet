import type { Notification } from '../../../domain/notification/notification';

export type ListNotificationsOutput = {
  items: Notification[];
  unreadCount: number;
};
