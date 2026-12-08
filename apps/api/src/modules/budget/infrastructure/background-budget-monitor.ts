import { Injectable } from '@nestjs/common';

import { BackgroundRunner } from '../../../shared/infrastructure/background/background-runner';
import { Logger } from '../../../shared/infrastructure/logger/logger';
import { CheckBudgetUseCase } from '../application/use-cases/check-budget/check-budget.use-case';
import { BudgetMonitor } from '../domain/budget-monitor';

@Injectable()
export class BackgroundBudgetMonitor extends BudgetMonitor {
  constructor(
    private readonly backgroundRunner: BackgroundRunner,
    private readonly checkBudget: CheckBudgetUseCase,
    private readonly logger: Logger,
  ) {
    super();
  }

  scheduleCheck(userId: string, categoryId: string): void {
    this.backgroundRunner.run(() =>
      this.checkBudget
        .execute({ userId, categoryId })
        .catch((error: unknown) => this.logger.error({ err: error, userId, categoryId }, 'budget.check_failed')),
    );
  }
}
