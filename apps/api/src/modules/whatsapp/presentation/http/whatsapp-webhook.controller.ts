import { Public } from '@nestjs/authentication';
import {
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Query,
  type RawBodyRequest,
  Req,
  Res,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import { BackgroundRunner } from '../../../../shared/infrastructure/background/background-runner';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { HandleIncomingMessageUseCase } from '../../application/use-cases/handle-incoming-message/handle-incoming-message.use-case';
import { matchesVerifyToken, verifyWebhookSignature } from '../../infrastructure/signature/signature';
import {
  ConfiguredWhatsappChannel,
  type WhatsappWebhookCredentials,
} from '../../infrastructure/whatsapp-channel/configured-whatsapp-channel';
import { parseReceivedWhatsappMessages, type ReceivedWhatsappMessage } from './received-whatsapp-messages';
import { whatsappNotAvailable } from './whatsapp-http-errors';

const SIGNATURE_HEADER = 'x-hub-signature-256';
const SUBSCRIBE_MODE = 'subscribe';
const MAX_WEBHOOK_PAYLOAD_BYTES = 1024 * 1024;
const EMPTY_RAW_BODY = Buffer.alloc(0);

export type WhatsappWebhookReceiptResponse = {
  received: number;
};

@SkipThrottle()
@Controller('api/whatsapp/webhook')
export class WhatsappWebhookController {
  constructor(
    private readonly channel: ConfiguredWhatsappChannel,
    private readonly handleIncomingMessage: HandleIncomingMessageUseCase,
    private readonly backgroundRunner: BackgroundRunner,
    private readonly logger: Logger,
  ) {}

  @Public()
  @Get()
  verifySubscription(
    @Query('hub.mode') mode: unknown,
    @Query('hub.verify_token') verifyToken: unknown,
    @Query('hub.challenge') challenge: unknown,
    @Res() response: Response,
  ): void {
    const credentials = this.requireWebhookCredentials();
    const isSubscription = mode === SUBSCRIBE_MODE;
    if (!isSubscription || !matchesVerifyToken(stringOrNull(verifyToken), credentials.verifyToken)) {
      throw new HttpException({ message: 'Forbidden' }, HttpStatus.FORBIDDEN);
    }

    response.statusCode = HttpStatus.OK;
    response.setHeader('Content-Type', 'text/plain');
    response.end(stringOrNull(challenge) ?? '');
  }

  @Public()
  @Post()
  @HttpCode(HttpStatus.OK)
  receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers(SIGNATURE_HEADER) signature: string | undefined,
  ): WhatsappWebhookReceiptResponse {
    const credentials = this.requireWebhookCredentials();
    const rawBody = request.rawBody ?? EMPTY_RAW_BODY;
    const isTooLarge = rawBody.length > MAX_WEBHOOK_PAYLOAD_BYTES;
    if (isTooLarge || !verifyWebhookSignature(rawBody, signature ?? null, credentials.appSecret)) {
      throw new HttpException({ message: 'Unauthorized' }, HttpStatus.UNAUTHORIZED);
    }

    const messages = parseReceivedWhatsappMessages(rawBody, credentials.phoneNumberId);
    if (messages.length > 0) {
      this.backgroundRunner.run(() => this.handleInArrivalOrder(messages));
    }
    return { received: messages.length };
  }

  private requireWebhookCredentials(): WhatsappWebhookCredentials {
    const credentials = this.channel.webhookCredentials();
    if (!credentials) {
      throw whatsappNotAvailable();
    }
    return credentials;
  }

  private async handleInArrivalOrder(messages: ReceivedWhatsappMessage[]): Promise<void> {
    for (const message of messages) {
      if (message.text === null) {
        this.logger.info({ kind: 'unsupported' }, 'whatsapp.message_ignored');
        continue;
      }

      try {
        const outcome = await this.handleIncomingMessage.execute({ id: message.id, phone: message.phone, text: message.text });
        this.logger.info({ kind: 'text', outcome }, 'whatsapp.message_handled');
      } catch (error) {
        this.logger.error({ err: error, kind: 'text' }, 'whatsapp.message_failed');
      }
    }
  }
}

function stringOrNull(queryValue: unknown): string | null {
  return typeof queryValue === 'string' ? queryValue : null;
}
