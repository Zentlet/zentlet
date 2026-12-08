import type { Budget } from '../../../domain/budget/budget';
import type { BudgetLimit } from '../../../domain/budget-limit/budget-limit';

export type BudgetWithLimits = { budget: Budget; limits: BudgetLimit[] };

export type ListBudgetsOutput = { budgets: BudgetWithLimits[] };
