import { NotificationChannel } from '../../domain/notification-channel/notification-channel';
import { NotificationChannelRegistry } from '../../domain/notification-channel/notification-channel-registry';
import { UnknownNotificationChannelError } from '../../domain/notification-channel/notification-channel.errors';

export class FakeNotificationChannelRegistry extends NotificationChannelRegistry {
  private readonly channels = new Map<string, NotificationChannel>();

  register(channel: NotificationChannel): void {
    this.channels.set(channel.name, channel);
  }

  isKnown(name: string): boolean {
    return this.channels.has(name);
  }

  get(name: string): NotificationChannel {
    const channel = this.channels.get(name);
    if (!channel) {
      throw new UnknownNotificationChannelError(name);
    }
    return channel;
  }
}
