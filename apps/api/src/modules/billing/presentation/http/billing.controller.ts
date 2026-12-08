import { CurrentUser, Public } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Param,
  Post,
  type RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';

import appConfig from '../../../../config/app/app.config';
import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { CancelSubscriptionUseCase } from '../../application/use-cases/cancel-subscription/cancel-subscription.use-case';
import { CreateCheckoutUseCase, type CheckoutOutcome } from '../../application/use-cases/create-checkout/create-checkout.use-case';
import { GetBillingSummaryUseCase } from '../../application/use-cases/get-billing-summary/get-billing-summary.use-case';
import { GetSubscriptionUseCase } from '../../application/use-cases/get-subscription/get-subscription.use-case';
import { HandleWebhookUseCase, type WebhookOutcome } from '../../application/use-cases/handle-webhook/handle-webhook.use-case';
import { RefundPaymentUseCase, type RefundOutcome } from '../../application/use-cases/refund-payment/refund-payment.use-case';
import type { WebhookRequest } from '../../domain/billing-provider/billing-provider';
import { PLANS, planPrice } from '../../domain/plan-catalog';
import { BillingAdminSecretGuard } from './billing-admin-secret.guard';
import { toBillingSummaryResponse, type BillingSummaryResponse } from './billing-summary.response';
import { checkoutSchema, type CheckoutBody } from './schemas/checkout.schema';
import { refundSchema, type RefundBody } from './schemas/refund.schema';

const WEB_APP_HOME_PATH = '/admin';

type HttpError = { message: string; status: HttpStatus };

const CHECKOUT_ERRORS: Record<Exclude<CheckoutOutcome['kind'], 'redirect'>, HttpError> = {
  already_subscribed: { message: 'Already subscribed', status: HttpStatus.CONFLICT },
  in_progress: { message: 'Checkout in progress', status: HttpStatus.CONFLICT },
};

const REFUND_ERRORS: Record<Exclude<RefundOutcome['kind'], 'refunded'>, HttpError> = {
  not_found: { message: 'Payment not found', status: HttpStatus.NOT_FOUND },
  not_refundable: { message: 'Payment is not refundable', status: HttpStatus.UNPROCESSABLE_ENTITY },
  conflict: { message: 'Payment changed during the refund, retry', status: HttpStatus.CONFLICT },
};

function firstString(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    return value[0];
  }
  return null;
}

function toWebhookRequest(request: RawBodyRequest<Request>): WebhookRequest {
  const { headers, query } = request;
  return {
    rawBody: request.rawBody?.toString('utf8') ?? '',
    headers: {
      signature: firstString(headers['x-signature']),
      requestId: firstString(headers['x-request-id']),
    },
    query: {
      dataId: firstString(query['data.id']) ?? firstString(query.id),
      type: firstString(query.type) ?? firstString(query.topic),
    },
  };
}

@Controller('api/billing')
export class BillingController {
  constructor(
    private readonly getBillingSummary: GetBillingSummaryUseCase,
    private readonly createCheckout: CreateCheckoutUseCase,
    private readonly cancelSubscription: CancelSubscriptionUseCase,
    private readonly getSubscription: GetSubscriptionUseCase,
    private readonly handleWebhook: HandleWebhookUseCase,
    private readonly refundPayment: RefundPaymentUseCase,
    @Inject(appConfig.KEY) private readonly app: Pick<ConfigType<typeof appConfig>, 'appUrl'>,
  ) {}

  @Get('me')
  async me(@CurrentUser() user: User): Promise<BillingSummaryResponse> {
    return this.summaryFor(user.id);
  }

  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  async checkout(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(checkoutSchema, 'Invalid body')) body: CheckoutBody,
  ): Promise<{ redirectUrl: string }> {
    const price = planPrice(body.planKey);
    const outcome = await this.createCheckout.execute({
      userId: user.id,
      planKey: body.planKey,
      payerEmail: user.email,
      amountCentsResolvedByCaller: price.amount,
      currency: price.currency,
      interval: price.interval,
      reason: `Zentlet ${PLANS[body.planKey].name}`,
      returnUrl: `${this.app.appUrl}${WEB_APP_HOME_PATH}?billing=return`,
    });
    if (outcome.kind !== 'redirect') {
      const { message, status } = CHECKOUT_ERRORS[outcome.kind];
      throw new HttpException({ message }, status);
    }
    return { redirectUrl: outcome.checkoutUrl };
  }

  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(@CurrentUser() user: User): Promise<BillingSummaryResponse> {
    await this.cancelSubscription.execute(user.id);
    return this.summaryFor(user.id);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  async sync(@CurrentUser() user: User): Promise<BillingSummaryResponse> {
    await this.getSubscription.execute({ userId: user.id, refreshFromProvider: true });
    return this.summaryFor(user.id);
  }

  @Public()
  @SkipThrottle()
  @Post('webhooks/:provider')
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Param('provider') providerName: string,
    @Req() request: RawBodyRequest<Request>,
  ): Promise<{ outcome: Exclude<WebhookOutcome, 'invalid'> }> {
    const outcome = await this.handleWebhook.execute(providerName, toWebhookRequest(request));
    if (outcome === 'invalid') {
      throw new HttpException({ message: 'Invalid notification' }, HttpStatus.UNAUTHORIZED);
    }
    return { outcome };
  }

  @Public()
  @UseGuards(BillingAdminSecretGuard)
  @Post('admin/refunds')
  @HttpCode(HttpStatus.OK)
  async refund(
    @Body(new UnprocessableEntitySchemaPipe(refundSchema, 'Invalid body')) body: RefundBody,
  ): Promise<Extract<RefundOutcome, { kind: 'refunded' }>> {
    const outcome = await this.refundPayment.execute(body);
    if (outcome.kind !== 'refunded') {
      const { message, status } = REFUND_ERRORS[outcome.kind];
      throw new HttpException({ message }, status);
    }
    return outcome;
  }

  private async summaryFor(userId: string): Promise<BillingSummaryResponse> {
    return toBillingSummaryResponse(await this.getBillingSummary.execute(userId));
  }
}
