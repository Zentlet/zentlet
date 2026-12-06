import { Injectable } from '@nestjs/common';

import type { BillingEventSource } from '../../domain/billing.types';
import { BillingProviderRegistry } from '../../domain/billing-provider/billing-provider-registry';
import type { SubscriptionSnapshot } from '../../domain/billing-provider/billing-provider';
import { BillingEventRepository } from '../../domain/billing-event/billing-event.repository';
import type { Subscription } from '../../domain/subscription/subscription';
import { SubscriptionRepository } from '../../domain/subscription/subscription.repository';
import { resolveStatus } from '../rules/subscription-lifecycle.rules';
import { BillingPaymentRepository } from '../../domain/billing-payment/billing-payment.repository';

export type CancelOptions = {
  source: BillingEventSource;
  immediate?: boolean;
  now?: Date;
};

@Injectable()
export class SubscriptionLifecycleService {
  constructor(
    private readonly subscriptionRepository: SubscriptionRepository,
    private readonly billingPaymentRepository: BillingPaymentRepository,
    private readonly billingEventRepository: BillingEventRepository,
    private readonly billingProviderRegistry: BillingProviderRegistry,
  ) {}

  async applySnapshot(subscription: Subscription, snapshot: SubscriptionSnapshot, now = new Date()): Promise<Subscription> {
    return this.withOneOptimisticRetry(subscription, (current) => this.resolveAndApply(current, snapshot, now));
  }

  private async resolveAndApply(
    subscription: Subscription,
    snapshot: SubscriptionSnapshot,
    now: Date,
  ): Promise<Subscription | 'conflict'> {
    const status = resolveStatus({
      providerStatus: snapshot.status,
      lastPaymentStatus: await this.billingPaymentRepository.findLatestStatus(subscription.id),
      trialEndsAt: subscription.trialEndsAt,
      now,
    });
    const isNewlyCanceled = status === 'canceled' && subscription.status !== 'canceled';

    const result = await this.subscriptionRepository.applyProviderState(subscription.id, subscription.version, {
      status,
      externalId: snapshot.externalId,
      currentPeriodEnd: snapshot.currentPeriodEnd ?? subscription.currentPeriodEnd,
      canceledAt: isNewlyCanceled ? now : subscription.canceledAt,
    });
    if (result === 'conflict') {
      return 'conflict';
    }

    if (status !== subscription.status) {
      await this.billingEventRepository.record({
        source: 'system',
        type: 'subscription.status_changed',
        userId: subscription.userId,
        subscriptionId: subscription.id,
        data: { from: subscription.status, to: status },
      });
    }

    return result;
  }

  async sync(subscription: Subscription): Promise<Subscription> {
    if (!subscription.externalId) {
      return subscription;
    }

    const provider = this.billingProviderRegistry.get(subscription.provider);
    const snapshot = await provider.getSubscription(subscription.externalId);
    return this.applySnapshot(subscription, snapshot);
  }

  async abandonPending(subscription: Subscription, now = new Date()): Promise<void> {
    await this.withOneOptimisticRetry(subscription, (current) =>
      this.subscriptionRepository.markAbandoned(current.id, current.version, now),
    );
    await this.billingEventRepository.record({
      source: 'system',
      type: 'checkout.abandoned',
      userId: subscription.userId,
      subscriptionId: subscription.id,
    });
  }

  async cancel(subscription: Subscription, { source, immediate = false, now = new Date() }: CancelOptions): Promise<void> {
    const { externalId } = subscription;
    const isOpenAtProvider = subscription.status !== 'canceled';
    if (externalId && isOpenAtProvider) {
      await this.billingProviderRegistry.get(subscription.provider).cancelSubscription(externalId);
    }

    if (subscription.status === 'pending') {
      await this.abandonPending(subscription, now);
      return;
    }

    await this.withOneOptimisticRetry(subscription, (current) => this.applyCancellation(current, source, immediate, now));
  }

  private async applyCancellation(
    subscription: Subscription,
    source: BillingEventSource,
    immediate: boolean,
    now: Date,
  ): Promise<'updated' | 'conflict'> {
    const paidAccessEnd = subscription.currentPeriodEnd ?? subscription.trialEndsAt;
    const accessUntil = immediate ? now : paidAccessEnd;

    const result = await this.subscriptionRepository.markCanceled(subscription.id, subscription.version, {
      canceledAt: subscription.canceledAt ?? now,
      accessUntil,
    });
    if (result === 'conflict') {
      return 'conflict';
    }

    await this.billingEventRepository.record({
      source,
      type: 'subscription.canceled',
      userId: subscription.userId,
      subscriptionId: subscription.id,
      data: { from: subscription.status, immediate, accessUntil: accessUntil?.toISOString() ?? null },
    });
    return 'updated';
  }

  private async withOneOptimisticRetry<T>(
    subscription: Subscription,
    attempt: (subscription: Subscription) => Promise<T | 'conflict'>,
  ): Promise<T> {
    const first = await attempt(subscription);
    if (first !== 'conflict') {
      return first;
    }

    const fresh = await this.subscriptionRepository.findByReference(subscription.provider, subscription.id);
    if (!fresh) {
      throw new Error(`Subscription disappeared mid-update: ${subscription.id}`);
    }
    const retried = await attempt(fresh);
    if (retried === 'conflict') {
      throw new Error(`Subscription ${subscription.id} kept conflicting after one retry`);
    }
    return retried;
  }
}
