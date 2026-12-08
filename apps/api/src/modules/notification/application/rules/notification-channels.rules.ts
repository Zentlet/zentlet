export type NotificationType = 'budget.alert' | 'budget.exceeded' | 'list.joined' | 'list.owned';

export const CHANNELS_BY_TYPE: Record<NotificationType, string[]> = {
  'budget.alert': ['email'],
  'budget.exceeded': ['email'],
  'list.joined': [],
  'list.owned': [],
};

export function channelFlag(channel: string): string {
  return `notifications-${channel}`;
}
