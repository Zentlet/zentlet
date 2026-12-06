import { Injectable } from '@nestjs/common';
import type { Prisma } from '@repo/database';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { LIVE_STATUSES } from '../../application/rules/subscription-lifecycle.rules';
import type {
  Cancellation,
  DueSubscriptionsQuery,
  NewSubscription,
  ProviderState,
  Subscription,
} from '../../domain/subscription/subscription';
import { SubscriptionRepository } from '../../domain/subscription/subscription.repository';
import { isUniqueViolation } from '../../../../shared/infrastructure/prisma/db-errors';
import { toSubscription, toSubscriptionOrNull } from './prisma-billing.mapper';

@Injectable()
export class PrismaSubscriptionRepository extends SubscriptionRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findHistory(userId: string, limit: number): Promise<Subscription[]> {
    const rows = await this.prisma.subscription.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map(toSubscription);
  }

  async findLive(userId: string): Promise<Subscription | null> {
    const row = await this.prisma.subscription.findFirst({
      where: { userId, status: { in: [...LIVE_STATUSES] } },
    });
    return toSubscriptionOrNull(row);
  }

  async findByExternalId(provider: string, externalId: string): Promise<Subscription | null> {
    const row = await this.prisma.subscription.findUnique({
      where: { provider_externalId: { provider, externalId } },
    });
    return toSubscriptionOrNull(row);
  }

  async findByReference(provider: string, id: string): Promise<Subscription | null> {
    const row = await this.prisma.subscription.findFirst({ where: { id, provider } });
    return toSubscriptionOrNull(row);
  }

  async findDue({ pendingCreatedBefore, periodEndedBefore, limit }: DueSubscriptionsQuery): Promise<Subscription[]> {
    const stalePending: Prisma.SubscriptionWhereInput = {
      status: 'pending',
      createdAt: { lt: pendingCreatedBefore },
    };
    const expiredPeriod: Prisma.SubscriptionWhereInput = {
      status: { in: ['trialing', 'active'] },
      currentPeriodEnd: { lt: periodEndedBefore },
    };
    const pastDue: Prisma.SubscriptionWhereInput = { status: 'past_due' };

    const rows = await this.prisma.subscription.findMany({
      where: { OR: [stalePending, expiredPeriod, pastDue] },
      orderBy: { updatedAt: 'asc' },
      take: limit,
    });
    return rows.map(toSubscription);
  }

  async createPending(subscription: NewSubscription): Promise<Subscription | 'live_exists'> {
    try {
      const row = await this.prisma.subscription.create({ data: { ...subscription, status: 'pending' } });
      return toSubscription(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'live_exists';
      }
      throw error;
    }
  }

  async attachCheckout(id: string, externalId: string, checkoutUrl: string): Promise<void> {
    await this.prisma.subscription.update({ where: { id }, data: { externalId, checkoutUrl, version: { increment: 1 } } });
  }

  async markAbandoned(id: string, previousVersion: number, abandonedAt: Date): Promise<'updated' | 'conflict'> {
    const { count } = await this.prisma.subscription.updateMany({
      where: { id, version: previousVersion },
      data: { status: 'canceled', canceledAt: abandonedAt, trialEndsAt: null, checkoutUrl: null, version: { increment: 1 } },
    });
    return count > 0 ? 'updated' : 'conflict';
  }

  async markCanceled(id: string, previousVersion: number, { canceledAt, accessUntil }: Cancellation): Promise<'updated' | 'conflict'> {
    const { count } = await this.prisma.subscription.updateMany({
      where: { id, version: previousVersion },
      data: { status: 'canceled', canceledAt, currentPeriodEnd: accessUntil, checkoutUrl: null, version: { increment: 1 } },
    });
    return count > 0 ? 'updated' : 'conflict';
  }

  async applyProviderState(id: string, previousVersion: number, state: ProviderState): Promise<Subscription | 'conflict'> {
    const { count } = await this.prisma.subscription.updateMany({
      where: { id, version: previousVersion },
      data: { ...state, version: { increment: 1 } },
    });
    if (count === 0) {
      return 'conflict';
    }
    const row = await this.prisma.subscription.findUniqueOrThrow({ where: { id } });
    return toSubscription(row);
  }
}
