import { Public } from '@nestjs/authentication';
import { Body, Controller, HttpCode, HttpException, Param, Post, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { ReceiveInboundEmailUseCase } from '../../../application/use-cases/receive-inbound-email/receive-inbound-email.use-case';
import { SyncGmailPushUseCase } from '../../../application/use-cases/sync-gmail-push/sync-gmail-push.use-case';
import { readPushEmailAddress } from './gmail-push-envelope';
import { GmailPushTokenGuard } from './gmail-push-token.guard';
import { inboundEmailProvider } from './inbound-email-providers';
import { InboundEmailSecretGuard } from './inbound-email-secret.guard';

type InboundEmailResponse = { outcome: Awaited<ReturnType<ReceiveInboundEmailUseCase['execute']>> };

@Public()
@SkipThrottle()
@Controller('api/inbox')
export class InboxWebhooksController {
  constructor(
    private readonly syncGmailPush: SyncGmailPushUseCase,
    private readonly receiveInboundEmail: ReceiveInboundEmailUseCase,
    private readonly logger: Logger,
  ) {}

  @Post('gmail/push')
  @UseGuards(GmailPushTokenGuard)
  @HttpCode(204)
  async gmailPush(@Body() payload: unknown): Promise<void> {
    const email = readPushEmailAddress(payload);
    const outcome = email ? await this.syncGmailPush.execute(email) : 'invalid';
    this.logger.info({ outcome }, 'inbox.gmail_push');
  }

  @Post('email/:provider')
  @UseGuards(InboundEmailSecretGuard)
  @HttpCode(200)
  async inboundEmail(@Param('provider') providerName: string, @Body() payload: unknown): Promise<InboundEmailResponse> {
    const provider = inboundEmailProvider(providerName);
    if (!provider) {
      throw new HttpException({ message: 'Unsupported provider' }, 404);
    }

    const email = provider(payload);
    if (!email) {
      throw new HttpException({ message: 'Invalid payload' }, 422);
    }

    const outcome = await this.receiveInboundEmail.execute(email);
    this.logger.info({ provider: providerName, outcome }, 'inbox.email_received');
    return { outcome };
  }
}
