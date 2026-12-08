import { vi } from 'vitest';
import { NotificationChannel } from '../../domain/notification-channel/notification-channel';

export class FakeNotificationChannel extends NotificationChannel {
  constructor(readonly name: string = 'email') {
    super();
  }

  send = vi.fn<NotificationChannel['send']>().mockResolvedValue(true);
}
