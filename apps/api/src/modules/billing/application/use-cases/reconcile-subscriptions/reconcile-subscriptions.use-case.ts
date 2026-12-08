import { Injectable } from '@nestjs/common';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import type { Subscription } from '../../../domain/subscription/subscription';
import { SubscriptionRepository } from '../../../domain/subscription/subscription.repository';
import { CHECKOUT_REUSE_MS } from '../../rules/subscription-lifecycle.rules';
import { SubscriptionLifecycleService } from '../../services/subscription-lifecycle.service';

const BATCH_SIZE = 100;
const PENDING_SYNC_AFTER_MS = 60 * 60 * 1000;
const PENDING_ABANDON_AFTER_MS = 7 * CHECKOUT_REUSE_MS;

export type ReconcileResult = {
  synced: number;
  abandoned: number;
  failed: number;
};

function isAbandonedCheckout(subscription: Subscription, now: Date): boolean {
  const age = now.getTime() - subscription.createdAt.getTime();
  return subscription.status === 'pending' && age > PENDING_ABANDON_AFTER_MS;
}

@Injectable()
export class ReconcileSubscriptionsUseCase {
  constructor(
    private readonly subscriptionRepository: SubscriptionRepository,
    private readonly subscriptionLifecycle: SubscriptionLifecycleService,
    private readonly logger: Logger,
  ) {}

  async execute(now = new Date()): Promise<ReconcileResult> {
    const due = await this.subscriptionRepository.findDue({
      pendingCreatedBefore: new Date(now.getTime() - PENDING_SYNC_AFTER_MS),
      periodEndedBefore: now,
      limit: BATCH_SIZE,
    });

    const result: ReconcileResult = { synced: 0, abandoned: 0, failed: 0 };
    for (const subscription of due) {
      try {
        const synced = await this.subscriptionLifecycle.sync(subscription);
        if (isAbandonedCheckout(synced, now)) {
          await this.subscriptionLifecycle.cancel(synced, { source: 'system', now });
          result.abandoned += 1;
        } else {
          result.synced += 1;
        }
      } catch (error) {
        result.failed += 1;
        this.logger.error({ err: error, subscriptionId: subscription.id }, 'billing.reconcile_failed');
      }
    }

    return result;
  }
}
