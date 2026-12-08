import type { BillingSummary } from '../../application/use-cases/get-billing-summary/get-billing-summary.use-case';
import type { BillingInterval, SubscriptionStatus } from '../../domain/billing.types';

export type BillingSummaryResponse = {
  plan: string;
  features: string[];
  status: SubscriptionStatus | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  isTrialEligible: boolean;
  hasPendingCheckout: boolean;
  price: { amount: number; currency: string; interval: BillingInterval };
};

export function toBillingSummaryResponse(summary: BillingSummary): BillingSummaryResponse {
  return {
    plan: summary.plan,
    features: summary.features,
    status: summary.status,
    trialEndsAt: summary.trialEndsAt?.toISOString() ?? null,
    currentPeriodEnd: summary.currentPeriodEnd?.toISOString() ?? null,
    isTrialEligible: summary.isTrialEligible,
    hasPendingCheckout: summary.hasPendingCheckout,
    price: { amount: summary.price.amount, currency: summary.price.currency, interval: summary.price.interval },
  };
}
