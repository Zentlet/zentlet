import type { Budget, BudgetKind, BudgetPeriodUnit } from '../../domain/budget/budget';
import type { BudgetAlert, BudgetAlertKind } from '../../domain/budget-alert/budget-alert';
import type { BudgetLimit } from '../../domain/budget-limit/budget-limit';
import { toISODate } from '../../application/rules/period.rules';

export type BudgetResponse = {
  id: string;
  categoryId: string;
  listId: string;
  kind: BudgetKind;
  periodUnit: BudgetPeriodUnit;
  periodCount: number;
  startDate: string;
  limits: { effectiveFrom: string; amount: number }[];
};

export type BudgetAlertResponse = {
  id: string;
  kind: BudgetAlertKind;
  value: number;
};

export function toBudgetResponse(budget: Budget, limits: BudgetLimit[]): BudgetResponse {
  return {
    id: budget.id,
    categoryId: budget.categoryId,
    listId: budget.listId,
    kind: budget.kind,
    periodUnit: budget.periodUnit,
    periodCount: budget.periodCount,
    startDate: toISODate(budget.startDate),
    limits: limits.map((limit) => ({ effectiveFrom: toISODate(limit.effectiveFrom), amount: limit.amount })),
  };
}

export function toBudgetAlertResponse(alert: BudgetAlert): BudgetAlertResponse {
  return { id: alert.id, kind: alert.kind, value: alert.value };
}
