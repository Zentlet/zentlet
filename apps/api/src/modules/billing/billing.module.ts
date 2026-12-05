import { Module } from '@nestjs/common';

import { CancelSubscriptionUseCase } from './application/use-cases/cancel-subscription/cancel-subscription.use-case';
import { CreateCheckoutUseCase } from './application/use-cases/create-checkout/create-checkout.use-case';
import { GetSubscriptionUseCase } from './application/use-cases/get-subscription/get-subscription.use-case';
import { HandleWebhookUseCase } from './application/use-cases/handle-webhook/handle-webhook.use-case';
import { RecordPaymentUseCase } from './application/use-cases/record-payment/record-payment.use-case';
import { RefundPaymentUseCase } from './application/use-cases/refund-payment/refund-payment.use-case';
import { SubscriptionLifecycleService } from './application/services/subscription-lifecycle.service';
import { BillingEventRepository } from './domain/billing-event/billing-event.repository';
import { BillingPaymentRepository } from './domain/billing-payment/billing-payment.repository';
import { BillingProviderRegistry } from './domain/billing-provider/billing-provider-registry';
import { SubscriptionRepository } from './domain/subscription/subscription.repository';
import { DefaultBillingProviderRegistry } from './infrastructure/default-billing-provider-registry';
import { MercadoPagoProvider } from './infrastructure/mercadopago/mercadopago.provider';
import { PrismaBillingEventRepository } from './infrastructure/prisma/prisma-billing-event.repository';
import { PrismaBillingPaymentRepository } from './infrastructure/prisma/prisma-billing-payment.repository';
import { PrismaSubscriptionRepository } from './infrastructure/prisma/prisma-subscription.repository';

@Module({
  providers: [
    MercadoPagoProvider,
    SubscriptionLifecycleService,
    CreateCheckoutUseCase,
    HandleWebhookUseCase,
    RecordPaymentUseCase,
    GetSubscriptionUseCase,
    CancelSubscriptionUseCase,
    RefundPaymentUseCase,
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
