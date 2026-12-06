import { Injectable } from '@nestjs/common';

import { Logger } from '../../../shared/infrastructure/logger/logger';
import { BudgetNotifier } from '../domain/budget-notifier';
import type { BudgetNotification } from '../domain/budget-notifier';

@Injectable()
export class LoggerBudgetNotifier extends BudgetNotifier {
  constructor(private readonly logger: Logger) {
    super();
  }

  async notify(notification: BudgetNotification): Promise<void> {
    this.logger.info({ ...notification }, 'budget.notice');
  }
}
