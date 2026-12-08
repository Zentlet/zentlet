import type { BudgetLimit } from './budget-limit';

export abstract class BudgetLimitRepository {
  abstract append(limit: BudgetLimit): Promise<BudgetLimit>;

  abstract findAllByBudgetId(budgetId: string): Promise<BudgetLimit[]>;

  abstract findAllByBudgetIds(budgetIds: string[]): Promise<BudgetLimit[]>;
}
