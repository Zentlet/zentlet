import { Injectable } from '@nestjs/common';
import type { Subscription } from '../../../domain/subscription';
import { SubscriptionRepository } from '../../../domain/subscription.repository';
import { SubscriptionLifecycleService } from '../../services/subscription-lifecycle.service';
import type { GetSubscriptionInput } from './get-subscription.input';

@Injectable()
export class GetSubscriptionUseCase {
  constructor(
    private readonly subscriptionRepository: SubscriptionRepository,
    private readonly subscriptionLifecycle: SubscriptionLifecycleService,
  ) {}

  async execute({ userId, sync = false }: GetSubscriptionInput): Promise<Subscription | null> {
    const live = await this.subscriptionRepository.findLive(userId);
    if (!live || !sync) return live;

    return this.subscriptionLifecycle.sync(live);
  }
}
