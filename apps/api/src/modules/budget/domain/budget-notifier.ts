export type BudgetNotice =
  { kind: 'exceeded' } | { kind: 'alert'; alertId: string; threshold: number };

export type BudgetNotification = {
  userId: string;
  budgetId: string;
  categoryId: string;
  periodFrom: string;
  spent: number;
  limit: number;
  notice: BudgetNotice;
};

export abstract class BudgetNotifier {
  abstract notify(notification: BudgetNotification): Promise<void>;
}
