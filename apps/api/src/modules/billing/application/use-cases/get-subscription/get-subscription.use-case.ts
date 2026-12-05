import { Injectable } from '@nestjs/common';

import type { Subscription } from '../../../domain/subscription/subscription';
import { SubscriptionRepository } from '../../../domain/subscription/subscription.repository';
import { SubscriptionLifecycleService } from '../../services/subscription-lifecycle.service';
import type { GetSubscriptionInput } from './get-subscription.input';

@Injectable()
export class GetSubscriptionUseCase {
  constructor(
    private readonly subscriptionRepository: SubscriptionRepository,
    private readonly subscriptionLifecycle: SubscriptionLifecycleService,
  ) {}

  async execute({ userId, refreshFromProvider = false }: GetSubscriptionInput): Promise<Subscription | null> {
    const live = await this.subscriptionRepository.findLive(userId);
    if (!live || !refreshFromProvider) {
      return live;
    }

    return this.subscriptionLifecycle.sync(live);
  }
}
