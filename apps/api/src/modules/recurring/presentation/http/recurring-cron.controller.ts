import { Public } from '@nestjs/authentication';
import { Controller, Get, UseGuards } from '@nestjs/common';

import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { CronSecretGuard } from '../../../../shared/presentation/http/cron-secret.guard';
import { MaterializeDueTransactionsUseCase } from '../../application/use-cases/materialize-due-transactions/materialize-due-transactions.use-case';
import type { MaterializeDueTransactionsOutput } from '../../application/use-cases/materialize-due-transactions/materialize-due-transactions.output';

@Controller('api/cron/recurring')
export class RecurringCronController {
  constructor(
    private readonly materializeDueTransactions: MaterializeDueTransactionsUseCase,
    private readonly logger: Logger,
  ) {}

  @Public()
  @UseGuards(CronSecretGuard)
  @Get()
  async materialize(): Promise<MaterializeDueTransactionsOutput> {
    const result = await this.materializeDueTransactions.execute();
    this.logger.info(result, 'cron.recurring');
    return result;
  }
}
