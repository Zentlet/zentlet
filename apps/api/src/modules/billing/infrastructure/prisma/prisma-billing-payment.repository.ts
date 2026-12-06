import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { isUniqueViolation } from '../../../../shared/infrastructure/prisma/db-errors';
import { BillingPaymentRepository } from '../../domain/billing-payment/billing-payment.repository';
import type { PaymentRecord, Refund } from '../../domain/billing-payment/billing-payment';
import type { PaymentStatus } from '../../domain/billing.types';
import { toPaymentStatus, toPaymentWithSubscription } from './prisma-billing.mapper';

const byProviderId = (provider: string, externalId: string) => ({ provider_externalId: { provider, externalId } });

@Injectable()
export class PrismaBillingPaymentRepository extends BillingPaymentRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findStatus(provider: string, externalId: string) {
    const payment = await this.prisma.billingPayment.findUnique({
      where: byProviderId(provider, externalId),
      select: { status: true },
    });
    return payment ? toPaymentStatus(payment.status) : null;
  }

  async findLatestStatus(subscriptionId: string) {
    const payment = await this.prisma.billingPayment.findFirst({
      where: { subscriptionId },
      orderBy: { createdAt: 'desc' },
      select: { status: true },
    });
    return payment ? toPaymentStatus(payment.status) : null;
  }

  async findWithSubscription(id: string) {
    const row = await this.prisma.billingPayment.findUnique({
      where: { id },
      include: { subscription: true },
    });
    return row ? toPaymentWithSubscription(row) : null;
  }

  async upsertIfStatusUnchanged(payment: PaymentRecord, expectedStatus: PaymentStatus | null): Promise<'applied' | 'conflict'> {
    if (expectedStatus === null) {
      try {
        await this.prisma.billingPayment.create({ data: payment });
        return 'applied';
      } catch (error) {
        if (isUniqueViolation(error)) {
          return 'conflict';
        }
        throw error;
      }
    }

    const { count } = await this.prisma.billingPayment.updateMany({
      where: { ...byProviderId(payment.provider, payment.externalId), status: expectedStatus },
      data: {
        status: payment.status,
        providerPaymentId: payment.providerPaymentId,
        paidAt: payment.paidAt,
      },
    });
    return count > 0 ? 'applied' : 'conflict';
  }

  async recordRefund(id: string, { previousRefundedAmount, refundedAmount, status }: Refund): Promise<'recorded' | 'conflict'> {
    const { count } = await this.prisma.billingPayment.updateMany({
      where: { id, refundedAmount: previousRefundedAmount },
      data: { refundedAmount, status },
    });
    return count === 0 ? 'conflict' : 'recorded';
  }
}
