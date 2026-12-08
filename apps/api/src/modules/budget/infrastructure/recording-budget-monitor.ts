import { BudgetMonitor } from '../domain/budget-monitor';

export type ScheduledBudgetCheck = { userId: string; categoryId: string };

export class RecordingBudgetMonitor extends BudgetMonitor {
  readonly scheduledChecks: ScheduledBudgetCheck[] = [];

  scheduleCheck(userId: string, categoryId: string): void {
    this.scheduledChecks.push({ userId, categoryId });
  }
}
