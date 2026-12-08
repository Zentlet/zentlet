import { Injectable } from '@nestjs/common';

import type { SubscriptionStatus } from '../../../domain/billing.types';
import { PAID_PLAN_KEYS, planFeatures, planPrice, type Feature, type PlanKey, type PlanPrice } from '../../../domain/plan-catalog';
import { SUBSCRIPTION_HISTORY_LIMIT } from '../../../domain/subscription/subscription';
import { SubscriptionRepository } from '../../../domain/subscription/subscription.repository';
import { TestPlanGrant } from '../../../domain/test-plan-grant';
import { effectivePlan } from '../../rules/subscription-access.rules';
import { isTrialEligible } from '../../rules/subscription-lifecycle.rules';

export type BillingSummary = {
  plan: PlanKey;
  features: Feature[];
  status: SubscriptionStatus | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  isTrialEligible: boolean;
  hasPendingCheckout: boolean;
  price: PlanPrice;
};

@Injectable()
export class GetBillingSummaryUseCase {
  constructor(
    private readonly subscriptionRepository: SubscriptionRepository,
    private readonly testPlanGrant: TestPlanGrant,
  ) {}

  async execute(userId: string, now = new Date()): Promise<BillingSummary> {
    const history = await this.subscriptionRepository.findHistory(userId, SUBSCRIPTION_HISTORY_LIMIT);
    const plan = this.testPlanGrant.isEnabled() ? 'pro' : effectivePlan(history, now);

    const latestSettled = history.find((subscription) => subscription.status !== 'pending');
    const shown = latestSettled ?? history[0];
    const offeredPlan = PAID_PLAN_KEYS[0];

    return {
      plan,
      features: [...planFeatures(plan)],
      status: shown?.status ?? null,
      trialEndsAt: shown?.trialEndsAt ?? null,
      currentPeriodEnd: shown?.currentPeriodEnd ?? null,
      isTrialEligible: isTrialEligible(history),
      hasPendingCheckout: history.some((subscription) => subscription.status === 'pending'),
      price: planPrice(offeredPlan),
    };
  }
}
