import { describe, expect, it } from 'vitest';

import type { Budget } from '../../../domain/budget/budget';
import { InMemoryBudgetLimitRepository } from '../../../infrastructure/budget-limit/in-memory-budget-limit.repository';
import { InMemoryBudgetRepository } from '../../../infrastructure/budget/in-memory-budget.repository';
import { ListBudgetsUseCase } from './list-budgets.use-case';

const USER_ID = 'user-1';

function budget(overrides: Partial<Budget>): Budget {
  return {
    id: 'b1',
    userId: USER_ID,
    categoryId: 'food',
    listId: 'list-1',
    kind: 'recurring',
    periodUnit: 'month',
    periodCount: 1,
    startDate: new Date('2026-09-01'),
    createdAt: new Date('2026-09-01T10:00:00Z'),
    updatedAt: new Date('2026-09-01T10:00:00Z'),
    ...overrides,
  };
}

async function setup() {
  const budgetRepository = new InMemoryBudgetRepository();
  const budgetLimitRepository = new InMemoryBudgetLimitRepository();
  return { budgetRepository, budgetLimitRepository, useCase: new ListBudgetsUseCase(budgetRepository, budgetLimitRepository) };
}

describe('ListBudgetsUseCase', () => {
  it('lists only the user budgets, oldest first, each with its limits in effective order', async () => {
    const { budgetRepository, budgetLimitRepository, useCase } = await setup();
    const newer = budget({ id: 'b2', categoryId: 'rent', createdAt: new Date('2026-09-02T10:00:00Z') });
    const older = budget({ id: 'b1' });
    const foreign = budget({ id: 'b3', userId: 'user-2', categoryId: 'fun' });
    await budgetRepository.create(newer);
    await budgetRepository.create(older);
    await budgetRepository.create(foreign);
    await budgetLimitRepository.append({ budgetId: 'b1', effectiveFrom: new Date('2026-10-01'), amount: 700 });
    await budgetLimitRepository.append({ budgetId: 'b1', effectiveFrom: new Date('2026-09-01'), amount: 600 });
    await budgetLimitRepository.append({ budgetId: 'b2', effectiveFrom: new Date('2026-09-01'), amount: 1200 });
    await budgetLimitRepository.append({ budgetId: 'b3', effectiveFrom: new Date('2026-09-01'), amount: 50 });

    const result = await useCase.execute({ userId: USER_ID });

    expect(result.budgets).toEqual([
      {
        budget: older,
        limits: [
          { budgetId: 'b1', effectiveFrom: new Date('2026-09-01'), amount: 600 },
          { budgetId: 'b1', effectiveFrom: new Date('2026-10-01'), amount: 700 },
        ],
      },
      { budget: newer, limits: [{ budgetId: 'b2', effectiveFrom: new Date('2026-09-01'), amount: 1200 }] },
    ]);
  });

  it('returns an empty list when the user has no budgets', async () => {
    const { useCase } = await setup();

    const result = await useCase.execute({ userId: USER_ID });

    expect(result.budgets).toEqual([]);
  });
});
