import type { WebhookNotification } from '../billing-provider/billing-provider';
import type { ClaimedWebhookEvent, NewBillingEvent, WebhookEventOutcome } from './billing-event';

export abstract class BillingEventRepository {
  abstract record(event: NewBillingEvent): Promise<void>;

  abstract claimWebhook(provider: string, notification: WebhookNotification): Promise<ClaimedWebhookEvent>;

  abstract markProcessed(id: string, outcome: WebhookEventOutcome): Promise<void>;
}
