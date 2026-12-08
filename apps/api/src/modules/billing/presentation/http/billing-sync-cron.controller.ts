import { Public } from '@nestjs/authentication';
import { Controller, Get, UseGuards } from '@nestjs/common';

import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { CronSecretGuard } from '../../../../shared/presentation/http/cron-secret.guard';
import {
  ReconcileSubscriptionsUseCase,
  type ReconcileResult,
} from '../../application/use-cases/reconcile-subscriptions/reconcile-subscriptions.use-case';

@Controller('api/cron/billing-sync')
export class BillingSyncCronController {
  constructor(
    private readonly reconcileSubscriptions: ReconcileSubscriptionsUseCase,
    private readonly logger: Logger,
  ) {}

  @Public()
  @UseGuards(CronSecretGuard)
  @Get()
  async run(): Promise<ReconcileResult> {
    const result = await this.reconcileSubscriptions.execute();
    this.logger.info(result, 'cron.billing_sync');
    return result;
  }
}
