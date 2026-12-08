import { Public } from '@nestjs/authentication';
import { Controller, Get, UseGuards } from '@nestjs/common';

import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { CronSecretGuard } from '../../../../shared/presentation/http/cron-secret.guard';
import { RenewGmailWatchesUseCase } from '../../application/use-cases/renew-gmail-watches/renew-gmail-watches.use-case';

type RenewGmailWatchesResponse = Awaited<ReturnType<RenewGmailWatchesUseCase['execute']>>;

@Controller('api/cron/gmail-watch')
export class GmailWatchCronController {
  constructor(
    private readonly renewGmailWatches: RenewGmailWatchesUseCase,
    private readonly logger: Logger,
  ) {}

  @Public()
  @UseGuards(CronSecretGuard)
  @Get()
  async renew(): Promise<RenewGmailWatchesResponse> {
    const result = await this.renewGmailWatches.execute();
    this.logger.info(result, 'cron.gmail_watch');
    return result;
  }
}
