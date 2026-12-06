import { Injectable } from '@nestjs/common';

import { BillingProviderRegistry } from '../../../domain/billing-provider/billing-provider-registry';
import type { PaymentSnapshot } from '../../../domain/billing-provider/billing-provider';
import { BillingPaymentRepository } from '../../../domain/billing-payment/billing-payment.repository';
import type { PaymentStatus } from '../../../domain/billing.types';
import { SubscriptionRepository } from '../../../domain/subscription/subscription.repository';
import { SubscriptionLifecycleService } from '../../services/subscription-lifecycle.service';

const LOCAL_REFUND_STATUSES: PaymentStatus[] = ['refunded', 'partially_refunded'];

function resolvePaymentStatus(current: PaymentStatus | null, incoming: PaymentStatus): PaymentStatus {
  if (isStaleApprovedSnapshotAfterLocalRefund(current, incoming)) {
    return current as PaymentStatus;
  }
  return incoming;
}

function isStaleApprovedSnapshotAfterLocalRefund(
  current: PaymentStatus | null,
  incoming: PaymentStatus,
): boolean {
  const refundedLocally = current !== null && LOCAL_REFUND_STATUSES.includes(current);
  const providerStillApproved = incoming === 'approved';
  return refundedLocally && providerStillApproved;
}

@Injectable()
export class RecordPaymentUseCase {
  constructor(
    private readonly subscriptionRepository: SubscriptionRepository,
    private readonly billingPaymentRepository: BillingPaymentRepository,
    private readonly billingProviderRegistry: BillingProviderRegistry,
    private readonly subscriptionLifecycle: SubscriptionLifecycleService,
  ) {}

  async execute(providerName: string, snapshot: PaymentSnapshot) {
    const subscription = await this.subscriptionRepository.findByExternalId(
      providerName,
      snapshot.subscriptionExternalId,
    );
    if (!subscription) {
      return null;
    }

    await this.recordWithOneOptimisticRetry(subscription.id, providerName, snapshot);

    if (subscription.externalId) {
      const provider = this.billingProviderRegistry.get(providerName);
      const subscriptionSnapshot = await provider.getSubscription(subscription.externalId);
      await this.subscriptionLifecycle.applySnapshot(subscription, subscriptionSnapshot);
    }

    return subscription;
  }

  private async recordWithOneOptimisticRetry(
    subscriptionId: string,
    providerName: string,
    snapshot: PaymentSnapshot,
  ): Promise<void> {
    const attempt = async (): Promise<'applied' | 'conflict'> => {
      const currentStatus = await this.billingPaymentRepository.findStatus(providerName, snapshot.externalId);
      return this.billingPaymentRepository.upsertIfStatusUnchanged(
        {
          subscriptionId,
          provider: providerName,
          externalId: snapshot.externalId,
          providerPaymentId: snapshot.providerPaymentId,
          status: resolvePaymentStatus(currentStatus, snapshot.status),
          amount: snapshot.amount,
          currency: snapshot.currency,
          paidAt: snapshot.paidAt,
        },
        currentStatus,
      );
    };

    if ((await attempt()) === 'applied') {
      return;
    }
    if ((await attempt()) === 'conflict') {
      throw new Error(`Payment ${providerName}:${snapshot.externalId} kept conflicting after one retry`);
    }
  }
}
