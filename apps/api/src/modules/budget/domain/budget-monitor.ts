export abstract class BudgetMonitor {
  abstract scheduleCheck(userId: string, categoryId: string): void;
}
