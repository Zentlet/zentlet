import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import type { Subscription } from '../../../domain/subscription/subscription';
import { FakeBillingProvider } from '../../../infrastructure/fake/fake-billing-provider';
import { FakeBillingProviderRegistry } from '../../../infrastructure/fake/fake-billing-provider-registry';
import { InMemoryBillingEventRepository } from '../../../infrastructure/in-memory/in-memory-billing-event.repository';
import { InMemoryBillingPaymentRepository } from '../../../infrastructure/in-memory/in-memory-billing-payment.repository';
import { InMemorySubscriptionRepository } from '../../../infrastructure/in-memory/in-memory-subscription.repository';
import { SubscriptionLifecycleService } from '../../services/subscription-lifecycle.service';
import { ReconcileSubscriptionsUseCase } from './reconcile-subscriptions.use-case';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('ReconcileSubscriptionsUseCase', () => {
  let subscriptionRepository: InMemorySubscriptionRepository;
  let billingEventRepository: InMemoryBillingEventRepository;
  let provider: FakeBillingProvider;
  let logger: FakeLogger;
  let useCase: ReconcileSubscriptionsUseCase;

  const createPending = async (userId: string): Promise<Subscription> => {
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

  const createActive = async (userId: string, externalId: string | null, currentPeriodEnd: Date): Promise<Subscription> => {
    const pending = await createPending(userId);
    const active = await subscriptionRepository.applyProviderState(pending.id, pending.version, {
      status: 'active',
      externalId,
      currentPeriodEnd,
      canceledAt: null,
    });
    if (active === 'conflict') {
      throw new Error('unexpected conflict');
    }
    return active;
  };

  beforeEach(() => {
    subscriptionRepository = new InMemorySubscriptionRepository();
    billingEventRepository = new InMemoryBillingEventRepository();
    provider = new FakeBillingProvider();
    logger = new FakeLogger();
    const lifecycle = new SubscriptionLifecycleService(
      subscriptionRepository,
      new InMemoryBillingPaymentRepository(),
      billingEventRepository,
      new FakeBillingProviderRegistry(provider),
    );
    useCase = new ReconcileSubscriptionsUseCase(subscriptionRepository, lifecycle, logger);
  });

  it('asks for checkouts pending for over an hour and periods that already ended, in batches of 100', async () => {
    const now = new Date();
    const findDue = vi.spyOn(subscriptionRepository, 'findDue');

    expect(await useCase.execute(now)).toEqual({ synced: 0, abandoned: 0, failed: 0 });

    expect(findDue).toHaveBeenCalledWith({
      pendingCreatedBefore: new Date(now.getTime() - 60 * 60 * 1000),
      periodEndedBefore: now,
      limit: 100,
    });
  });

  it('syncs, abandons checkouts pending for over 7 days and counts failures without stopping the batch', async () => {
    const now = new Date(Date.now() + 8 * DAY_MS);
    const periodEnded = new Date(Date.now() - DAY_MS);
    const synced = await createActive('user-synced', null, periodEnded);
    const abandoned = await createPending('user-abandoned');
    const broken = await createActive('user-broken', 'pre-broken', periodEnded);
    const providerTimeout = new Error('timeout');
    provider.getSubscription.mockRejectedValue(providerTimeout);
    const loggedError = vi.spyOn(logger, 'error');

    expect(await useCase.execute(now)).toEqual({ synced: 1, abandoned: 1, failed: 1 });

    expect(await subscriptionRepository.findByReference('mercadopago', synced.id)).toMatchObject({ status: 'active' });
    expect(await subscriptionRepository.findByReference('mercadopago', abandoned.id)).toMatchObject({
      status: 'canceled',
      canceledAt: now,
    });
    expect(billingEventRepository.recorded).toContainEqual(
      expect.objectContaining({ type: 'checkout.abandoned', subscriptionId: abandoned.id, source: 'system' }),
    );
    expect(loggedError).toHaveBeenCalledWith(
      { err: providerTimeout, subscriptionId: broken.id },
      'billing.reconcile_failed',
    );
  });

  it('syncs a pending checkout younger than 7 days without abandoning it', async () => {
    const now = new Date(Date.now() + 2 * DAY_MS);
    const pending = await createPending('user-1');

    expect(await useCase.execute(now)).toEqual({ synced: 1, abandoned: 0, failed: 0 });

    expect(await subscriptionRepository.findByReference('mercadopago', pending.id)).toMatchObject({ status: 'pending' });
  });
});
