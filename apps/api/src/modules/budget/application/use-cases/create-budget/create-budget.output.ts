import type { Budget } from '../../../domain/budget/budget';
import type { BudgetLimit } from '../../../domain/budget-limit/budget-limit';

export type CreateBudgetOutput = {
  budget: Budget;
  limits: BudgetLimit[];
  created: boolean;
};
