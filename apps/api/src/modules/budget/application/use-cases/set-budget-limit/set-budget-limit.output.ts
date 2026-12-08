import type { Budget } from '../../../domain/budget/budget';
import type { BudgetLimit } from '../../../domain/budget-limit/budget-limit';

export type SetBudgetLimitOutput = { budget: Budget; limits: BudgetLimit[] };
