import type { BillingInterval } from '../../../domain/billing.types';

export type CreateCheckoutInput = {
  userId: string;
  planKey: string;
  payerEmail: string;
  amountCentsResolvedByCaller: number;
  currency: string;
  interval: BillingInterval;
  reason: string;
  returnUrl: string;
  trialDays?: number;
};
