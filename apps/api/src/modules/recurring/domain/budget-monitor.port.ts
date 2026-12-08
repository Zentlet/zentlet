export abstract class BudgetMonitorPort {
  abstract scheduleCheck(userId: string, categoryId: string): void;
}
