import type {
  Cancellation,
  DueSubscriptionsQuery,
  NewSubscription,
  ProviderState,
  Subscription,
} from './subscription';

export abstract class SubscriptionRepository {
  abstract findHistory(userId: string, limit: number): Promise<Subscription[]>;

  abstract findLive(userId: string): Promise<Subscription | null>;

  abstract findByExternalId(provider: string, externalId: string): Promise<Subscription | null>;

  abstract findByReference(provider: string, id: string): Promise<Subscription | null>;

  abstract findDue(query: DueSubscriptionsQuery): Promise<Subscription[]>;

  abstract createPending(subscription: NewSubscription): Promise<Subscription | 'live_exists'>;

  abstract attachCheckout(id: string, externalId: string, checkoutUrl: string): Promise<void>;

  abstract markAbandoned(id: string, previousVersion: number, abandonedAt: Date): Promise<'updated' | 'conflict'>;

  abstract markCanceled(id: string, previousVersion: number, cancellation: Cancellation): Promise<'updated' | 'conflict'>;

  abstract applyProviderState(id: string, previousVersion: number, state: ProviderState): Promise<Subscription | 'conflict'>;
}
