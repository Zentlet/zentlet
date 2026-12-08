import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { planFeatures } from '../../../domain/plan-catalog';
import { TestPlanGrant } from '../../../domain/test-plan-grant';
import { InMemorySubscriptionRepository } from '../../../infrastructure/in-memory/in-memory-subscription.repository';
import { GetBillingSummaryUseCase } from './get-billing-summary.use-case';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-10-15T12:00:00Z');

class SwitchableTestPlanGrant extends TestPlanGrant {
  enabled = false;

  isEnabled(): boolean {
    return this.enabled;
  }
}

describe('GetBillingSummaryUseCase', () => {
  let subscriptionRepository: InMemorySubscriptionRepository;
  let testPlanGrant: SwitchableTestPlanGrant;
  let useCase: GetBillingSummaryUseCase;

  const createPending = async (userId: string) => {
    const pending = await subscriptionRepository.createPending({
      userId,
      planKey: 'pro',
      amount: 1490,
      currency: 'PEN',
      interval: 'month',
      provider: 'mercadopago',
      trialEndsAt: null,
    });
    if (pending === 'live_exists') {
      throw new Error('unexpected live_exists');
    }
    return pending;
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    subscriptionRepository = new InMemorySubscriptionRepository();
    testPlanGrant = new SwitchableTestPlanGrant();
    useCase = new GetBillingSummaryUseCase(subscriptionRepository, testPlanGrant);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is free with the trial available and the offered plan price when the user has no subscriptions', async () => {
    const summary = await useCase.execute('user-1', NOW);

    expect(summary).toEqual({
      plan: 'free',
      features: [...planFeatures('free')],
      status: null,
      trialEndsAt: null,
      currentPeriodEnd: null,
      isTrialEligible: true,
      hasPendingCheckout: false,
      price: { amount: 1490, currency: 'PEN', interval: 'month' },
    });
  });

  it('shows the latest settled subscription even when a newer checkout is pending', async () => {
    const periodEnd = new Date(NOW.getTime() + 10 * DAY_MS);
    const settled = await createPending('user-1');
    await subscriptionRepository.markCanceled(settled.id, settled.version, { canceledAt: NOW, accessUntil: periodEnd });
    vi.setSystemTime(new Date(NOW.getTime() + 1000));
    await createPending('user-1');

    const summary = await useCase.execute('user-1', NOW);

    expect(summary).toMatchObject({
      plan: 'pro',
      features: [...planFeatures('pro')],
      status: 'canceled',
      currentPeriodEnd: periodEnd,
      hasPendingCheckout: true,
    });
  });

  it('grants pro to anyone while the test plan grant is enabled', async () => {
    testPlanGrant.enabled = true;

    const summary = await useCase.execute('user-1', NOW);

    expect(summary.plan).toBe('pro');
    expect(summary.features).toEqual([...planFeatures('pro')]);
  });
});
