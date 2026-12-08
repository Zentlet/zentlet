import type { SubscriptionStatus } from '../../domain/billing.types';
import { DEFAULT_PLAN, isPlanKey, type PlanKey } from '../../domain/plan-catalog';

const DAY_MS = 24 * 60 * 60 * 1000;
export const PAST_DUE_GRACE_DAYS = 10;

export type AccessWindow = {
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
};

const isBefore = (now: Date, limit: Date | null, extraMs = 0) =>
  limit !== null && now.getTime() < limit.getTime() + extraMs;

export function grantsAccess(subscription: AccessWindow, now: Date): boolean {
  switch (subscription.status) {
    case 'active':
      return true;
    case 'trialing':
      return isBefore(now, subscription.trialEndsAt);
    case 'past_due':
      return isBefore(now, subscription.currentPeriodEnd, PAST_DUE_GRACE_DAYS * DAY_MS);
    case 'canceled':
      return isBefore(now, subscription.currentPeriodEnd);
    case 'pending':
      return false;
  }
}

export function effectivePlan(history: (AccessWindow & { planKey: string })[], now: Date): PlanKey {
  const granting = history.find((subscription) => grantsAccess(subscription, now));
  if (granting && isPlanKey(granting.planKey)) {
    return granting.planKey;
  }
  return DEFAULT_PLAN;
}
