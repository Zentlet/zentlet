import { Injectable } from '@nestjs/common';

import { BudgetMonitor } from '../../../budget/domain/budget-monitor';
import { BudgetMonitorPort } from '../../domain/transaction/budget-monitor.port';

@Injectable()
export class BudgetModuleMonitorAdapter extends BudgetMonitorPort {
  constructor(private readonly budgetMonitor: BudgetMonitor) {
    super();
  }

  scheduleCheck(userId: string, categoryId: string): void {
    this.budgetMonitor.scheduleCheck(userId, categoryId);
  }
}
