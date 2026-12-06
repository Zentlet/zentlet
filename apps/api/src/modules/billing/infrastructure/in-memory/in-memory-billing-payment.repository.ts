import { Injectable } from '@nestjs/common';

import type { PaymentStatus } from '../../domain/billing.types';
import { BillingPaymentRepository } from '../../domain/billing-payment/billing-payment.repository';
import type { BillingPayment, PaymentRecord, PaymentWithSubscription, Refund } from '../../domain/billing-payment/billing-payment';
import type { Subscription } from '../../domain/subscription/subscription';

@Injectable()
export class InMemoryBillingPaymentRepository extends BillingPaymentRepository {
  private readonly payments = new Map<string, BillingPayment>();
  private readonly subscriptions = new Map<string, Subscription>();

  registerSubscription(subscription: Subscription): void {
    this.subscriptions.set(subscription.id, subscription);
  }

  seedPayment(payment: BillingPayment): void {
    this.payments.set(payment.id, payment);
  }

  async findStatus(provider: string, externalId: string): Promise<PaymentStatus | null> {
    const payment = this.findByProviderId(provider, externalId);
    return payment?.status ?? null;
  }

  async findLatestStatus(subscriptionId: string): Promise<PaymentStatus | null> {
    const latest = [...this.payments.values()]
      .filter((payment) => payment.subscriptionId === subscriptionId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    return latest?.status ?? null;
  }

  async findWithSubscription(id: string): Promise<PaymentWithSubscription | null> {
    const payment = this.payments.get(id);
    if (!payment) {
      return null;
    }
    const subscription = this.subscriptions.get(payment.subscriptionId);
    if (!subscription) {
      return null;
    }
    return { ...payment, subscription };
  }

  async upsertIfStatusUnchanged(payment: PaymentRecord, expectedStatus: PaymentStatus | null): Promise<'applied' | 'conflict'> {
    const existing = this.findByProviderId(payment.provider, payment.externalId);

    if (expectedStatus === null) {
      if (existing) {
        return 'conflict';
      }
      const now = new Date();
      const created: BillingPayment = { ...payment, id: crypto.randomUUID(), refundedAmount: 0, createdAt: now, updatedAt: now };
      this.payments.set(created.id, created);
      return 'applied';
    }

    if (!existing || existing.status !== expectedStatus) {
      return 'conflict';
    }
    this.payments.set(existing.id, {
      ...existing,
      status: payment.status,
      providerPaymentId: payment.providerPaymentId,
      paidAt: payment.paidAt,
      updatedAt: new Date(),
    });
    return 'applied';
  }

  async recordRefund(id: string, { previousRefundedAmount, refundedAmount, status }: Refund): Promise<'recorded' | 'conflict'> {
    const existing = this.payments.get(id);
    if (!existing || existing.refundedAmount !== previousRefundedAmount) {
      return 'conflict';
    }
    this.payments.set(id, { ...existing, refundedAmount, status, updatedAt: new Date() });
    return 'recorded';
  }

  private findByProviderId(provider: string, externalId: string): BillingPayment | undefined {
    return [...this.payments.values()].find(
      (payment) => payment.provider === provider && payment.externalId === externalId,
    );
  }
}
