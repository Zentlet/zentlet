import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import appConfig from '../../../../../config/app/app.config';
import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { SubscriptionLifecycleService } from '../../../application/services/subscription-lifecycle.service';
import { CancelSubscriptionUseCase } from '../../../application/use-cases/cancel-subscription/cancel-subscription.use-case';
import { CreateCheckoutUseCase } from '../../../application/use-cases/create-checkout/create-checkout.use-case';
import { GetBillingSummaryUseCase } from '../../../application/use-cases/get-billing-summary/get-billing-summary.use-case';
import { GetSubscriptionUseCase } from '../../../application/use-cases/get-subscription/get-subscription.use-case';
import { HandleWebhookUseCase } from '../../../application/use-cases/handle-webhook/handle-webhook.use-case';
import { RecordPaymentUseCase } from '../../../application/use-cases/record-payment/record-payment.use-case';
import { RefundPaymentUseCase } from '../../../application/use-cases/refund-payment/refund-payment.use-case';
import type { SubscriptionStatus } from '../../../domain/billing.types';
import { BillingEventRepository } from '../../../domain/billing-event/billing-event.repository';
import type { BillingPayment } from '../../../domain/billing-payment/billing-payment';
import { BillingPaymentRepository } from '../../../domain/billing-payment/billing-payment.repository';
import type { WebhookNotification } from '../../../domain/billing-provider/billing-provider';
import { BillingProviderRegistry } from '../../../domain/billing-provider/billing-provider-registry';
import type { Subscription } from '../../../domain/subscription/subscription';
import { SubscriptionRepository } from '../../../domain/subscription/subscription.repository';
import { TestPlanGrant } from '../../../domain/test-plan-grant';
import { ConfigTestPlanGrant } from '../../../infrastructure/config-test-plan-grant';
import { FakeBillingProvider } from '../../../infrastructure/fake/fake-billing-provider';
import { FakeBillingProviderRegistry } from '../../../infrastructure/fake/fake-billing-provider-registry';
import { InMemoryBillingEventRepository } from '../../../infrastructure/in-memory/in-memory-billing-event.repository';
import { InMemoryBillingPaymentRepository } from '../../../infrastructure/in-memory/in-memory-billing-payment.repository';
import { InMemorySubscriptionRepository } from '../../../infrastructure/in-memory/in-memory-subscription.repository';
import { BillingController } from '../billing.controller';

const BILLING_ADMIN_SECRET = 'billing-admin-secret-for-tests';
const APP_URL = 'https://app.example.com';
const DAY_MS = 24 * 60 * 60 * 1000;

const FREE_SUMMARY = {
  plan: 'free',
  features: ['transactions', 'dashboard', 'categories', 'ai'],
  status: null,
  trialEndsAt: null,
  currentPeriodEnd: null,
  isTrialEligible: true,
  hasPendingCheckout: false,
  price: { amount: 1490, currency: 'PEN', interval: 'month' },
};
const PRO_FEATURES = ['transactions', 'dashboard', 'categories', 'ai', 'budgets', 'export', 'email_import'];

describe('BillingController', () => {
  let testApp: HttpTestApp;
  let subscriptionRepository: InMemorySubscriptionRepository;
  let billingPaymentRepository: InMemoryBillingPaymentRepository;
  let billingEventRepository: InMemoryBillingEventRepository;
  let provider: FakeBillingProvider;

  const server = () => testApp.app.getHttpServer();

  const createPending = async (userId: string, trialEndsAt: Date | null = null): Promise<Subscription> => {
    const pending = await subscriptionRepository.createPending({
      userId,
      planKey: 'pro',
      amount: 1490,
      currency: 'PEN',
      interval: 'month',
      provider: 'mercadopago',
      trialEndsAt,
    });
    if (pending === 'live_exists') {
      throw new Error('unexpected live_exists');
    }
    return pending;
  };

  const createSettled = async (
    userId: string,
    status: SubscriptionStatus,
    currentPeriodEnd: Date | null,
    trialEndsAt: Date | null = null,
  ): Promise<Subscription> => {
    const pending = await createPending(userId, trialEndsAt);
    const settled = await subscriptionRepository.applyProviderState(pending.id, pending.version, {
      status,
      externalId: `pre-${userId}`,
      currentPeriodEnd,
      canceledAt: null,
    });
    if (settled === 'conflict') {
      throw new Error('unexpected conflict');
    }
    return settled;
  };

  beforeEach(async () => {
    subscriptionRepository = new InMemorySubscriptionRepository();
    billingPaymentRepository = new InMemoryBillingPaymentRepository();
    billingEventRepository = new InMemoryBillingEventRepository();
    provider = new FakeBillingProvider();
    testApp = await buildBillingTestApp();
  });

  const buildBillingTestApp = (globalThrottleLimitPerMinute?: number) =>
    buildHttpTestApp({
      globalThrottleLimitPerMinute,
      controllers: [BillingController],
      providers: [
        SubscriptionLifecycleService,
        GetBillingSummaryUseCase,
        CreateCheckoutUseCase,
        CancelSubscriptionUseCase,
        GetSubscriptionUseCase,
        HandleWebhookUseCase,
        RecordPaymentUseCase,
        RefundPaymentUseCase,
        { provide: SubscriptionRepository, useValue: subscriptionRepository },
        { provide: BillingPaymentRepository, useValue: billingPaymentRepository },
        { provide: BillingEventRepository, useValue: billingEventRepository },
        { provide: BillingProviderRegistry, useValue: new FakeBillingProviderRegistry(provider) },
        { provide: TestPlanGrant, useClass: ConfigTestPlanGrant },
        { provide: Logger, useValue: new FakeLogger() },
        { provide: ConfigService, useValue: new ConfigService({ BILLING_ADMIN_SECRET }) },
        { provide: appConfig.KEY, useValue: { appUrl: APP_URL, nodeEnv: 'test' } },
      ],
    });

  afterEach(async () => {
    await testApp.app.close();
  });

  describe('GET /api/billing/me', () => {
    it('answers 401 without a session', async () => {
      const response = await request(server()).get('/api/billing/me').expect(401);

      expect(response.body).toMatchObject({ message: 'Unauthorized' });
    });

    it('answers the free summary for a user without subscriptions', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get('/api/billing/me').expect(200);

      expect(response.body).toEqual(FREE_SUMMARY);
    });

    it('answers dates as ISO strings for the shown subscription', async () => {
      const trialEndsAt = new Date(Date.now() + 5 * DAY_MS);
      const currentPeriodEnd = new Date(Date.now() + 30 * DAY_MS);
      await createSettled('user-1', 'trialing', currentPeriodEnd, trialEndsAt);
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.get('/api/billing/me').expect(200);

      expect(response.body).toEqual({
        plan: 'pro',
        features: PRO_FEATURES,
        status: 'trialing',
        trialEndsAt: trialEndsAt.toISOString(),
        currentPeriodEnd: currentPeriodEnd.toISOString(),
        isTrialEligible: false,
        hasPendingCheckout: false,
        price: { amount: 1490, currency: 'PEN', interval: 'month' },
      });
    });
  });

  describe('POST /api/billing/checkout', () => {
    it('answers 401 without a session', async () => {
      await request(server()).post('/api/billing/checkout').send({ planKey: 'pro' }).expect(401);

      expect(provider.createCheckout).not.toHaveBeenCalled();
    });

    it('answers 422 with the first issue when the plan is not a paid plan', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/billing/checkout').send({ planKey: 'free' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^planKey: /) });
      expect(provider.createCheckout).not.toHaveBeenCalled();
    });

    it('answers 200 with the provider redirect url, charging the catalog price to the session email', async () => {
      provider.createCheckout.mockResolvedValue({ externalId: 'pre-1', checkoutUrl: 'https://mp.example.com/checkout/1' });
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/billing/checkout').send({ planKey: 'pro' }).expect(200);

      expect(response.body).toEqual({ redirectUrl: 'https://mp.example.com/checkout/1' });
      expect(provider.createCheckout).toHaveBeenCalledWith(
        expect.objectContaining({
          reason: 'Zentlet Pro',
          payerEmail: 'user-1@example.com',
          amount: 1490,
          currency: 'PEN',
          interval: 'month',
          returnUrl: `${APP_URL}/admin?billing=return`,
        }),
      );
    });

    it('answers 409 "Already subscribed" when the user already has a settled subscription', async () => {
      await createSettled('user-1', 'active', new Date(Date.now() + 30 * DAY_MS));
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/billing/checkout').send({ planKey: 'pro' }).expect(409);

      expect(response.body).toEqual({ message: 'Already subscribed' });
    });

    it('answers 409 "Checkout in progress" when a checkout is still being opened', async () => {
      await createPending('user-1');
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/billing/checkout').send({ planKey: 'pro' }).expect(409);

      expect(response.body).toEqual({ message: 'Checkout in progress' });
    });
  });

  describe('POST /api/billing/cancel', () => {
    it('answers 401 without a session', async () => {
      await request(server()).post('/api/billing/cancel').expect(401);
    });

    it('cancels the live subscription at the provider and answers 200 with the updated summary', async () => {
      const currentPeriodEnd = new Date(Date.now() + 20 * DAY_MS);
      await createSettled('user-1', 'active', currentPeriodEnd);
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/billing/cancel').expect(200);

      expect(provider.cancelSubscription).toHaveBeenCalledWith('pre-user-1');
      expect(response.body).toMatchObject({
        plan: 'pro',
        status: 'canceled',
        currentPeriodEnd: currentPeriodEnd.toISOString(),
      });
    });

    it('answers 200 with the unchanged summary when there is nothing to cancel', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/billing/cancel').expect(200);

      expect(response.body).toEqual(FREE_SUMMARY);
      expect(provider.cancelSubscription).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/billing/sync', () => {
    it('answers 401 without a session', async () => {
      await request(server()).post('/api/billing/sync').expect(401);
    });

    it('applies the provider state to the live subscription and answers 200 with the updated summary', async () => {
      const pending = await createPending('user-1');
      await subscriptionRepository.attachCheckout(pending.id, 'pre-1', 'https://mp.example.com/checkout/1');
      const currentPeriodEnd = new Date(Date.now() + 30 * DAY_MS);
      provider.getSubscription.mockResolvedValue({ externalId: 'pre-1', reference: pending.id, status: 'active', currentPeriodEnd });
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/billing/sync').expect(200);

      expect(provider.getSubscription).toHaveBeenCalledWith('pre-1');
      expect(response.body).toMatchObject({
        plan: 'pro',
        status: 'active',
        currentPeriodEnd: currentPeriodEnd.toISOString(),
        hasPendingCheckout: false,
      });
    });

    it('answers 200 with the unchanged summary when there is no live subscription', async () => {
      const agent = await testApp.signedInAs('user-1');

      const response = await agent.post('/api/billing/sync').expect(200);

      expect(response.body).toEqual(FREE_SUMMARY);
      expect(provider.getSubscription).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/billing/webhooks/:provider', () => {
    const rawBody = '{"id":12345,"type":"subscription_preapproval","data":{"id":"pre-1"}}';
    const ignoredNotification: WebhookNotification = {
      eventId: 'subscription_preapproval:12345',
      type: 'subscription_preapproval',
      resource: 'ignored',
      resourceId: 'pre-1',
    };

    const postWebhook = (providerName: string, query: string) =>
      request(server())
        .post(`/api/billing/webhooks/${providerName}?${query}`)
        .set('Content-Type', 'application/json')
        .set('x-signature', 'ts=1,v1=abc')
        .set('x-request-id', 'req-1')
        .send(rawBody);

    it('hands the exact raw body, signature headers and query to the provider without a session', async () => {
      provider.parseWebhook.mockReturnValue(ignoredNotification);

      const response = await postWebhook('mercadopago', 'data.id=pre-1&type=subscription_preapproval').expect(200);

      expect(response.body).toEqual({ outcome: 'ignored' });
      expect(provider.parseWebhook).toHaveBeenCalledWith({
        rawBody,
        headers: { signature: 'ts=1,v1=abc', requestId: 'req-1' },
        query: { dataId: 'pre-1', type: 'subscription_preapproval' },
      });
    });

    it('is never throttled per IP, so Mercado Pago retries are not answered with 429', async () => {
      await testApp.app.close();
      testApp = await buildBillingTestApp(1);
      provider.parseWebhook.mockReturnValue(ignoredNotification);

      await postWebhook('mercadopago', 'data.id=pre-1&type=subscription_preapproval').expect(200);
      await postWebhook('mercadopago', 'data.id=pre-1&type=subscription_preapproval').expect(200);
    });

    it('keeps the per-IP throttle on admin refunds, which only a secret protects', async () => {
      await testApp.app.close();
      testApp = await buildBillingTestApp(1);

      await request(server()).post('/api/billing/admin/refunds').send({}).expect(401);
      await request(server()).post('/api/billing/admin/refunds').send({}).expect(429);
    });

    it('falls back to the legacy id and topic query parameters like apps/web', async () => {
      provider.parseWebhook.mockReturnValue(ignoredNotification);

      await postWebhook('mercadopago', 'id=pre-1&topic=subscription_preapproval').expect(200);

      expect(provider.parseWebhook).toHaveBeenCalledWith(
        expect.objectContaining({ query: { dataId: 'pre-1', type: 'subscription_preapproval' } }),
      );
    });

    it('answers 401 "Invalid notification" and records nothing when the signature is invalid', async () => {
      provider.parseWebhook.mockReturnValue(null);
      const claimWebhook = vi.spyOn(billingEventRepository, 'claimWebhook');

      const response = await postWebhook('mercadopago', 'data.id=pre-1&type=subscription_preapproval').expect(401);

      expect(response.body).toEqual({ message: 'Invalid notification' });
      expect(claimWebhook).not.toHaveBeenCalled();
      expect(billingEventRepository.recorded).toEqual([]);
      expect(provider.getSubscription).not.toHaveBeenCalled();
    });

    it('answers 401 "Invalid notification" for an unknown provider without parsing anything', async () => {
      const response = await postWebhook('stripe', 'data.id=pre-1').expect(401);

      expect(response.body).toEqual({ message: 'Invalid notification' });
      expect(provider.parseWebhook).not.toHaveBeenCalled();
    });

    it('applies a subscription notification and answers "duplicate" when it is delivered again', async () => {
      const pending = await createPending('user-1');
      await subscriptionRepository.attachCheckout(pending.id, 'pre-1', 'https://mp.example.com/checkout/1');
      provider.parseWebhook.mockReturnValue({ ...ignoredNotification, resource: 'subscription' });
      provider.getSubscription.mockResolvedValue({
        externalId: 'pre-1',
        reference: pending.id,
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 30 * DAY_MS),
      });

      const first = await postWebhook('mercadopago', 'data.id=pre-1&type=subscription_preapproval').expect(200);
      const redelivered = await postWebhook('mercadopago', 'data.id=pre-1&type=subscription_preapproval').expect(200);

      expect(first.body).toEqual({ outcome: 'processed' });
      expect(redelivered.body).toEqual({ outcome: 'duplicate' });
      expect(await subscriptionRepository.findByReference('mercadopago', pending.id)).toMatchObject({ status: 'active' });
      expect(provider.getSubscription).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /api/billing/admin/refunds', () => {
    const seedPayment = async (overrides: Partial<BillingPayment> = {}): Promise<BillingPayment> => {
      const subscription = await createSettled('user-1', 'active', new Date(Date.now() + 30 * DAY_MS));
      billingPaymentRepository.registerSubscription(subscription);
      const now = new Date();
      const payment: BillingPayment = {
        id: crypto.randomUUID(),
        subscriptionId: subscription.id,
        provider: 'mercadopago',
        externalId: 'auth-pay-1',
        providerPaymentId: 'pay-1',
        status: 'approved',
        amount: 1490,
        refundedAmount: 0,
        currency: 'PEN',
        paidAt: now,
        createdAt: now,
        updatedAt: now,
        ...overrides,
      };
      billingPaymentRepository.seedPayment(payment);
      return payment;
    };

    const postRefund = (body: object, authorization = `Bearer ${BILLING_ADMIN_SECRET}`) =>
      request(server()).post('/api/billing/admin/refunds').set('Authorization', authorization).send(body);

    it('answers 401 without the admin bearer secret or with a wrong one', async () => {
      const payment = await seedPayment();
      const body = { paymentId: payment.id, mode: 'full' };

      const missing = await request(server()).post('/api/billing/admin/refunds').send(body).expect(401);
      const wrong = await postRefund(body, 'Bearer wrong').expect(401);

      expect(missing.body).toEqual({ message: 'Unauthorized' });
      expect(wrong.body).toEqual({ message: 'Unauthorized' });
      expect(provider.refundPayment).not.toHaveBeenCalled();
    });

    it('answers 422 with the first issue for an invalid body', async () => {
      const response = await postRefund({ paymentId: 'not-a-uuid', mode: 'full' }).expect(422);

      expect(response.body).toEqual({ message: expect.stringMatching(/^paymentId: /) });
    });

    it('refunds the payment at the provider and answers 200 with the outcome', async () => {
      const payment = await seedPayment();

      const response = await postRefund({ paymentId: payment.id, mode: 'full' }).expect(200);

      expect(response.body).toEqual({ kind: 'refunded', amount: 1490, status: 'refunded' });
      expect(provider.refundPayment).toHaveBeenCalledWith({
        providerPaymentId: 'pay-1',
        amount: 1490,
        idempotencyKey: `refund:${payment.id}:0`,
      });
    });

    it('answers 404 "Payment not found" for an unknown payment', async () => {
      const response = await postRefund({ paymentId: crypto.randomUUID(), mode: 'full' }).expect(404);

      expect(response.body).toEqual({ message: 'Payment not found' });
    });

    it('answers 422 "Payment is not refundable" for a payment that was never approved', async () => {
      const payment = await seedPayment({ status: 'pending' });

      const response = await postRefund({ paymentId: payment.id, mode: 'full' }).expect(422);

      expect(response.body).toEqual({ message: 'Payment is not refundable' });
      expect(provider.refundPayment).not.toHaveBeenCalled();
    });

    it('answers 409 when the payment changed during the refund', async () => {
      const payment = await seedPayment();
      vi.spyOn(billingPaymentRepository, 'recordRefund').mockResolvedValue('conflict');

      const response = await postRefund({ paymentId: payment.id, mode: 'full' }).expect(409);

      expect(response.body).toEqual({ message: 'Payment changed during the refund, retry' });
    });
  });
});
