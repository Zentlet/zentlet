import { Module } from '@nestjs/common';

import { CancelSubscriptionUseCase } from './application/use-cases/cancel-subscription/cancel-subscription.use-case';
import { CreateCheckoutUseCase } from './application/use-cases/create-checkout/create-checkout.use-case';
import { GetBillingSummaryUseCase } from './application/use-cases/get-billing-summary/get-billing-summary.use-case';
import { GetSubscriptionUseCase } from './application/use-cases/get-subscription/get-subscription.use-case';
import { HandleWebhookUseCase } from './application/use-cases/handle-webhook/handle-webhook.use-case';
import { ReconcileSubscriptionsUseCase } from './application/use-cases/reconcile-subscriptions/reconcile-subscriptions.use-case';
import { RecordPaymentUseCase } from './application/use-cases/record-payment/record-payment.use-case';
import { RefundPaymentUseCase } from './application/use-cases/refund-payment/refund-payment.use-case';
import { SubscriptionLifecycleService } from './application/services/subscription-lifecycle.service';
import { BillingEventRepository } from './domain/billing-event/billing-event.repository';
import { BillingPaymentRepository } from './domain/billing-payment/billing-payment.repository';
import { BillingProviderRegistry } from './domain/billing-provider/billing-provider-registry';
import { SubscriptionRepository } from './domain/subscription/subscription.repository';
import { TestPlanGrant } from './domain/test-plan-grant';
import { ConfigTestPlanGrant } from './infrastructure/config-test-plan-grant';
import { DefaultBillingProviderRegistry } from './infrastructure/default-billing-provider-registry';
import { MercadoPagoProvider } from './infrastructure/mercadopago/mercadopago.provider';
import { PrismaBillingEventRepository } from './infrastructure/prisma/prisma-billing-event.repository';
import { PrismaBillingPaymentRepository } from './infrastructure/prisma/prisma-billing-payment.repository';
import { PrismaSubscriptionRepository } from './infrastructure/prisma/prisma-subscription.repository';
import { BillingSyncCronController } from './presentation/http/billing-sync-cron.controller';
import { BillingController } from './presentation/http/billing.controller';

@Module({
  controllers: [BillingController, BillingSyncCronController],
  providers: [
    MercadoPagoProvider,
    SubscriptionLifecycleService,
    CreateCheckoutUseCase,
    HandleWebhookUseCase,
    RecordPaymentUseCase,
    GetSubscriptionUseCase,
    CancelSubscriptionUseCase,
    RefundPaymentUseCase,
    GetBillingSummaryUseCase,
    ReconcileSubscriptionsUseCase,
    { provide: TestPlanGrant, useClass: ConfigTestPlanGrant },
    { provide: SubscriptionRepository, useClass: PrismaSubscriptionRepository },
    { provide: BillingPaymentRepository, useClass: PrismaBillingPaymentRepository },
    { provide: BillingEventRepository, useClass: PrismaBillingEventRepository },
    { provide: BillingProviderRegistry, useClass: DefaultBillingProviderRegistry },
  ],
  exports: [
    CreateCheckoutUseCase,
    HandleWebhookUseCase,
    RecordPaymentUseCase,
    GetSubscriptionUseCase,
    CancelSubscriptionUseCase,
    RefundPaymentUseCase,
  ],
})
export class BillingModule {}
