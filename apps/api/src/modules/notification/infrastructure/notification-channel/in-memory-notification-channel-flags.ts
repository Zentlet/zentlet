import { NotificationChannelFlags } from '../../domain/notification-channel/notification-channel-flags';

export class InMemoryNotificationChannelFlags extends NotificationChannelFlags {
  private readonly enabledKeys = new Set<string>();

  async isEnabled(userId: string, channel: string): Promise<boolean> {
    return this.enabledKeys.has(`${userId}:${channel}`);
  }

  enable(userId: string, channel: string): void {
    this.enabledKeys.add(`${userId}:${channel}`);
  }
}
