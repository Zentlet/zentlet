import type { BudgetAlertKind } from '../../domain/budget-alert/budget-alert';

export type AlertRule = { kind: BudgetAlertKind; value: number };

export type RankedAlert = AlertRule & { id: string };

export type DueBudgetNotice = { type: 'budget.alert' | 'budget.exceeded'; dedupeKey: string };

export type BudgetNoticeState = {
  budgetId: string;
  periodFrom: string;
  spent: number;
  limit: number;
  alerts: RankedAlert[];
  sentKeys: string[];
};

const PERCENT = 100;

export const MAX_ALERTS = 5;

export const DEFAULT_ALERTS: AlertRule[] = [{ kind: 'percent', value: 80 }];

export function alertThreshold({ kind, value }: AlertRule, limit: number): number {
  return kind === 'percent' ? (limit * value) / PERCENT : value;
}

export function isAlertBelowLimit(alert: AlertRule, limit: number): boolean {
  return alertThreshold(alert, limit) < limit;
}

export function noticeKeyPrefix(budgetId: string, periodFrom: string): string {
  return `budget:${budgetId}:${periodFrom}:`;
}

function exceededKey(budgetId: string, periodFrom: string): string {
  return `${noticeKeyPrefix(budgetId, periodFrom)}exceeded`;
}

function alertKey(budgetId: string, periodFrom: string, alertId: string): string {
  return `${noticeKeyPrefix(budgetId, periodFrom)}alert:${alertId}`;
}

function highestSentThreshold({ budgetId, periodFrom, limit, alerts, sentKeys }: BudgetNoticeState): number {
  const sent = alerts.filter((alert) => sentKeys.includes(alertKey(budgetId, periodFrom, alert.id)));
  return Math.max(-Infinity, ...sent.map((alert) => alertThreshold(alert, limit)));
}

function highestReachedAlert({ spent, limit, alerts }: BudgetNoticeState): RankedAlert | null {
  return alerts
    .filter((alert) => isAlertBelowLimit(alert, limit) && alertThreshold(alert, limit) <= spent)
    .reduce<RankedAlert | null>(
      (top, alert) => (!top || alertThreshold(alert, limit) > alertThreshold(top, limit) ? alert : top),
      null,
    );
}

export function dueBudgetNotice(state: BudgetNoticeState): DueBudgetNotice | null {
  const { budgetId, periodFrom, spent, limit, sentKeys } = state;
  const exceeded = exceededKey(budgetId, periodFrom);
  if (sentKeys.includes(exceeded)) {
    return null;
  }
  if (spent > limit) {
    return { type: 'budget.exceeded', dedupeKey: exceeded };
  }

  const reached = highestReachedAlert(state);
  if (!reached || alertThreshold(reached, limit) <= highestSentThreshold(state)) {
    return null;
  }
  return { type: 'budget.alert', dedupeKey: alertKey(budgetId, periodFrom, reached.id) };
}
