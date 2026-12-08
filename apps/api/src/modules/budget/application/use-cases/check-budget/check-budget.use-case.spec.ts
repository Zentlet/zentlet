import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SummarizeTransactionsUseCase } from '../../../../transaction/application/use-cases/summarize-transactions/summarize-transactions.use-case';
import type { Transaction } from '../../../../transaction/domain/transaction/transaction';
import { InMemoryTransactionRepository } from '../../../../transaction/infrastructure/transaction/in-memory-transaction.repository';
import type { Budget } from '../../../domain/budget/budget';
import { InMemoryAccountPreferencesAdapter } from '../../../infrastructure/in-memory-account-preferences.adapter';
import { InMemoryBudgetNotifier } from '../../../infrastructure/in-memory-budget-notifier';
import { InMemoryBudgetAlertRepository } from '../../../infrastructure/budget-alert/in-memory-budget-alert.repository';
import { InMemoryBudgetLimitRepository } from '../../../infrastructure/budget-limit/in-memory-budget-limit.repository';
import { InMemoryBudgetRepository } from '../../../infrastructure/budget/in-memory-budget.repository';
import { CheckBudgetUseCase } from './check-budget.use-case';

const USER_ID = 'user-1';
const CATEGORY_ID = 'food';
const LIST_ID = 'list-1';
const NOW = new Date('2026-10-01T03:00:00.000Z');

const budget: Budget = {
  id: 'b1',
  userId: USER_ID,
  categoryId: CATEGORY_ID,
  listId: LIST_ID,
  kind: 'recurring',
  periodUnit: 'month',
  periodCount: 1,
  startDate: new Date('2026-09-01'),
  createdAt: new Date('2026-09-01'),
  updatedAt: new Date('2026-09-01'),
};

function expense(amount: number, transactionDate: string, overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: crypto.randomUUID(),
    userId: USER_ID,
    type: 'expense',
    amount,
    categoryId: CATEGORY_ID,
    description: null,
    reference: null,
    transactionDate: new Date(transactionDate),
    recurringTransactionId: null,
    listId: LIST_ID,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

async function setup() {
  const budgets = new InMemoryBudgetRepository();
  const limits = new InMemoryBudgetLimitRepository();
  const alerts = new InMemoryBudgetAlertRepository();
  const transactions = new InMemoryTransactionRepository();
  const preferences = new InMemoryAccountPreferencesAdapter();
  const notifier = new InMemoryBudgetNotifier();

  await budgets.create(budget);
  budgets.seedCategoryName(CATEGORY_ID, 'Comida');
  await limits.append({ budgetId: budget.id, effectiveFrom: new Date('2026-09-01'), amount: 1000 });
  await alerts.replaceAllForBudget(budget.id, [{ kind: 'percent', value: 80 }]);

  const useCase = new CheckBudgetUseCase(
    budgets,
    limits,
    alerts,
    new SummarizeTransactionsUseCase(transactions),
    preferences,
    notifier,
  );
  const spend = async (...entries: Transaction[]) => {
    for (const entry of entries) {
      await transactions.create(entry);
    }
  };
  return { useCase, budgets, limits, alerts, preferences, notifier, spend };
}

describe('CheckBudgetUseCase', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stores the reached alert for the period of the user's local day", async () => {
    const { useCase, preferences, notifier, spend } = await setup();
    preferences.seed(USER_ID, { currency: 'USD', timezone: 'America/Lima' });
    await spend(expense(850, '2026-09-20'));

    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    expect(notifier.stored).toEqual([
      {
        type: 'budget.alert',
        userId: USER_ID,
        dedupeKey: expect.stringMatching(/^budget:b1:2026-09-01:alert:/),
        data: {
          budgetId: 'b1',
          categoryName: 'Comida',
          currency: 'USD',
          spent: 850,
          limit: 1000,
          periodFrom: '2026-09-01',
        },
      },
    ]);
  });

  it('measures the period of the local day, not the UTC day', async () => {
    const { useCase, preferences, notifier, spend } = await setup();
    preferences.seed(USER_ID, { currency: 'PEN', timezone: 'UTC' });
    await spend(expense(850, '2026-09-20'));

    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    expect(notifier.stored).toEqual([]);
  });

  it('stores the alert only once when the check runs again in the same period', async () => {
    const { useCase, notifier, spend } = await setup();
    await spend(expense(850, '2026-09-20'));

    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });
    await spend(expense(50, '2026-09-21'));
    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    expect(notifier.stored).toHaveLength(1);
  });

  it('stores exceeded once the spend passes the limit, after the alert, and nothing more in that period', async () => {
    const { useCase, notifier, spend } = await setup();
    await spend(expense(850, '2026-09-20'));
    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    await spend(expense(200, '2026-09-22'));
    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });
    await spend(expense(10, '2026-09-23'));
    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    expect(notifier.stored.map((notice) => notice.type)).toEqual(['budget.alert', 'budget.exceeded']);
    expect(notifier.stored[1]).toMatchObject({ dedupeKey: 'budget:b1:2026-09-01:exceeded', data: { spent: 1050, limit: 1000 } });
  });

  it('stores nothing below every threshold', async () => {
    const { useCase, notifier, spend } = await setup();
    await spend(expense(400, '2026-09-20'));

    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    expect(notifier.stored).toEqual([]);
  });

  it('counts only expenses of that category, list and period', async () => {
    const { useCase, notifier, spend } = await setup();
    await spend(
      expense(700, '2026-09-20'),
      expense(500, '2026-08-31'),
      expense(500, '2026-09-20', { type: 'income' }),
      expense(500, '2026-09-20', { categoryId: 'transport' }),
      expense(500, '2026-09-20', { listId: 'list-2' }),
      expense(500, '2026-10-01'),
    );

    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    expect(notifier.stored).toEqual([]);
  });

  it('stores nothing without a budget for the category', async () => {
    const { useCase, notifier, spend } = await setup();
    await spend(expense(5000, '2026-09-20', { categoryId: 'transport' }));

    await useCase.execute({ userId: USER_ID, categoryId: 'transport' });

    expect(notifier.stored).toEqual([]);
  });

  it('stores nothing before the budget has started', async () => {
    const { useCase, budgets, notifier, spend } = await setup();
    await budgets.deleteOwned(budget.id, USER_ID);
    await budgets.create({ ...budget, startDate: new Date('2026-11-01') });
    await spend(expense(5000, '2026-09-20'));

    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    expect(notifier.stored).toEqual([]);
  });

  it('checks every list budget of the category', async () => {
    const { useCase, budgets, limits, notifier, spend } = await setup();
    await budgets.create({ ...budget, id: 'b2', listId: 'list-2' });
    await limits.append({ budgetId: 'b2', effectiveFrom: new Date('2026-09-01'), amount: 100 });
    await spend(expense(150, '2026-09-20', { listId: 'list-2' }));

    await useCase.execute({ userId: USER_ID, categoryId: CATEGORY_ID });

    expect(notifier.stored).toEqual([
      expect.objectContaining({ type: 'budget.exceeded', dedupeKey: 'budget:b2:2026-09-01:exceeded' }),
    ]);
  });

  it("does not check another user's budget for the same category", async () => {
    const { useCase, notifier, spend } = await setup();
    await spend(expense(5000, '2026-09-20', { userId: 'user-2' }));

    await useCase.execute({ userId: 'user-2', categoryId: CATEGORY_ID });

    expect(notifier.stored).toEqual([]);
  });
});
