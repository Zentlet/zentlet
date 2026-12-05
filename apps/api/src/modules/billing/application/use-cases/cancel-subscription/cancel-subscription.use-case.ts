import { Injectable } from '@nestjs/common';

import type { BillingEventSource } from '../../../domain/billing.types';
import { SubscriptionRepository } from '../../../domain/subscription/subscription.repository';
import { SubscriptionLifecycleService } from '../../services/subscription-lifecycle.service';

@Injectable()
export class CancelSubscriptionUseCase {
  constructor(
    private readonly subscriptionRepository: SubscriptionRepository,
    private readonly subscriptionLifecycle: SubscriptionLifecycleService,
  ) {}

  async execute(userId: string, source: BillingEventSource = 'user'): Promise<boolean> {
    const live = await this.subscriptionRepository.findLive(userId);
    if (!live) {
      return false;
    }

    await this.subscriptionLifecycle.cancel(live, { source });
    return true;
  }
}
