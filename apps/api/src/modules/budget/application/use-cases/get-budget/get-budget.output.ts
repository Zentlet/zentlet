import type { Budget } from '../../../domain/budget/budget';
import type { BudgetAlert } from '../../../domain/budget-alert/budget-alert';
import type { BudgetLimit } from '../../../domain/budget-limit/budget-limit';

export type GetBudgetOutput = {
  budget: Budget;
  limits: BudgetLimit[];
  alerts: BudgetAlert[];
};
