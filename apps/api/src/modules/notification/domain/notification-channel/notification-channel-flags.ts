export abstract class NotificationChannelFlags {
  abstract isEnabled(userId: string, channel: string): Promise<boolean>;
}
