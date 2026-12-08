import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { SubscriptionLifecycleService } from '../../../application/services/subscription-lifecycle.service';
import { ReconcileSubscriptionsUseCase } from '../../../application/use-cases/reconcile-subscriptions/reconcile-subscriptions.use-case';
import { BillingEventRepository } from '../../../domain/billing-event/billing-event.repository';
import { BillingPaymentRepository } from '../../../domain/billing-payment/billing-payment.repository';
import { BillingProviderRegistry } from '../../../domain/billing-provider/billing-provider-registry';
import { SubscriptionRepository } from '../../../domain/subscription/subscription.repository';
import { FakeBillingProvider } from '../../../infrastructure/fake/fake-billing-provider';
import { FakeBillingProviderRegistry } from '../../../infrastructure/fake/fake-billing-provider-registry';
import { InMemoryBillingEventRepository } from '../../../infrastructure/in-memory/in-memory-billing-event.repository';
import { InMemoryBillingPaymentRepository } from '../../../infrastructure/in-memory/in-memory-billing-payment.repository';
import { InMemorySubscriptionRepository } from '../../../infrastructure/in-memory/in-memory-subscription.repository';
import { BillingSyncCronController } from '../billing-sync-cron.controller';

const CRON_SECRET = 'cron-secret-for-tests';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('BillingSyncCronController', () => {
  let testApp: HttpTestApp;
  let subscriptionRepository: InMemorySubscriptionRepository;

  const server = () => testApp.app.getHttpServer();

  beforeEach(async () => {
    subscriptionRepository = new InMemorySubscriptionRepository();
    testApp = await buildHttpTestApp({
      controllers: [BillingSyncCronController],
      providers: [
        SubscriptionLifecycleService,
        ReconcileSubscriptionsUseCase,
        { provide: SubscriptionRepository, useValue: subscriptionRepository },
        { provide: BillingPaymentRepository, useValue: new InMemoryBillingPaymentRepository() },
        { provide: BillingEventRepository, useValue: new InMemoryBillingEventRepository() },
        { provide: BillingProviderRegistry, useValue: new FakeBillingProviderRegistry(new FakeBillingProvider()) },
        { provide: Logger, useValue: new FakeLogger() },
        { provide: ConfigService, useValue: new ConfigService({ CRON_SECRET }) },
      ],
    });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  it('answers 401 without the cron bearer secret or with a wrong one', async () => {
    const missing = await request(server()).get('/api/cron/billing-sync').expect(401);
    const wrong = await request(server()).get('/api/cron/billing-sync').set('Authorization', 'Bearer wrong').expect(401);

    expect(missing.body).toEqual({ message: 'Unauthorized' });
    expect(wrong.body).toEqual({ message: 'Unauthorized' });
  });

  it('reconciles due subscriptions and answers 200 with the counts', async () => {
    const pending = await subscriptionRepository.createPending({
      userId: 'user-1',
      planKey: 'pro',
      amount: 1490,
      currency: 'PEN',
      interval: 'month',
      provider: 'mercadopago',
      trialEndsAt: null,
    });
    if (pending === 'live_exists') {
      throw new Error('unexpected live_exists');
    }
    await subscriptionRepository.applyProviderState(pending.id, pending.version, {
      status: 'active',
      externalId: null,
      currentPeriodEnd: new Date(Date.now() - DAY_MS),
      canceledAt: null,
    });

    const response = await request(server())
      .get('/api/cron/billing-sync')
      .set('Authorization', `Bearer ${CRON_SECRET}`)
      .expect(200);

    expect(response.body).toEqual({ synced: 1, abandoned: 0, failed: 0 });
  });
});
