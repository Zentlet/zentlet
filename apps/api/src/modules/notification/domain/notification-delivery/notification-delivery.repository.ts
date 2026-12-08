import type { ClaimedDelivery, DeliveryOutcome } from './notification-delivery';

export abstract class NotificationDeliveryRepository {
  abstract createPending(notificationId: string, channels: string[]): Promise<string[]>;

  abstract claim(id: string, now: Date, leaseUntil: Date): Promise<ClaimedDelivery | null>;

  abstract saveOutcome(id: string, outcome: DeliveryOutcome): Promise<void>;
  abstract findDueIds(now: Date, limit: number): Promise<string[]>;
}
