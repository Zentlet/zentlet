import type { NotificationType } from '../../rules/notification-channels.rules';

export type NotifyInput = {
  userId: string;
  type: NotificationType;
  data: Record<string, unknown>;
  dedupeKey: string | null;
};
