import type { PaymentStatus } from '../billing.types';
import type { PaymentRecord, PaymentWithSubscription, Refund } from './billing-payment';

export abstract class BillingPaymentRepository {
  abstract findStatus(provider: string, externalId: string): Promise<PaymentStatus | null>;

  abstract findLatestStatus(subscriptionId: string): Promise<PaymentStatus | null>;

  abstract findWithSubscription(id: string): Promise<PaymentWithSubscription | null>;

  abstract upsertIfStatusUnchanged(payment: PaymentRecord, expectedStatus: PaymentStatus | null): Promise<'applied' | 'conflict'>;

  abstract recordRefund(id: string, refund: Refund): Promise<'recorded' | 'conflict'>;
}
