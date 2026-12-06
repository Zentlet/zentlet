import type { BillingEventSource } from '../billing.types';
import type { Subscription } from '../subscription/subscription';

export type BillingEventData = Record<string, string | number | boolean | null>;

export type BillingEventType =
  | 'checkout.started'
  | 'checkout.abandoned'
  | 'subscription.status_changed'
  | 'subscription.canceled'
  | 'payment.refunded';

export type NewBillingEvent = {
  source: BillingEventSource;
  type: BillingEventType;
  userId?: string;
  subscriptionId?: string;
  data?: BillingEventData;
};

export type ClaimedWebhookEvent = {
  id: string;
  processedAt: Date | null;
};

export type WebhookEventOutcome =
  | { kind: 'ignored' }
  | { kind: 'unmatched' }
  | { kind: 'matched'; subscription: Pick<Subscription, 'id' | 'userId'> };
