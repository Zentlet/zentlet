import type { NewBudgetAlert } from '../../../domain/budget-alert/budget-alert';

export type ReplaceBudgetAlertsInput = {
  userId: string;
  budgetId: string;
  alerts: NewBudgetAlert[];
};
