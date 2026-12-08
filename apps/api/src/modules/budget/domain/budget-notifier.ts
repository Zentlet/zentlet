export type BudgetNoticeType = 'budget.alert' | 'budget.exceeded';

export type BudgetNoticeData = {
  budgetId: string;
  categoryName: string;
  currency: string;
  spent: number;
  limit: number;
  periodFrom: string;
};

export type BudgetNotice = {
  type: BudgetNoticeType;
  userId: string;
  dedupeKey: string;
  data: BudgetNoticeData;
};

export abstract class BudgetNotifier {
  abstract sentKeys(userId: string, dedupeKeyPrefix: string): Promise<string[]>;
  abstract notify(notice: BudgetNotice): Promise<void>;
}
