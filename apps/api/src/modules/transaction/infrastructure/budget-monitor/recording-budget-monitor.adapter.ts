import { BudgetMonitorPort } from '../../domain/transaction/budget-monitor.port';

export type ScheduledBudgetCheck = { userId: string; categoryId: string };

export class RecordingBudgetMonitorAdapter extends BudgetMonitorPort {
  readonly scheduledChecks: ScheduledBudgetCheck[] = [];

  scheduleCheck(userId: string, categoryId: string): void {
    this.scheduledChecks.push({ userId, categoryId });
  }
}
