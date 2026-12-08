import { beforeEach, describe, expect, it } from 'vitest';

import type { Budget } from '../../../domain/budget/budget';
import { BudgetNotFoundError } from '../../../domain/budget.errors';
import { InMemoryBudgetRepository } from '../../../infrastructure/budget/in-memory-budget.repository';
import { DeleteBudgetUseCase } from './delete-budget.use-case';

const USER_ID = 'user-1';

const budget: Budget = {
  id: 'b1',
  userId: USER_ID,
  categoryId: 'food',
  listId: 'list-1',
  kind: 'recurring',
  periodUnit: 'month',
  periodCount: 1,
  startDate: new Date('2026-09-01'),
  createdAt: new Date('2026-09-01'),
  updatedAt: new Date('2026-09-01'),
};

describe('DeleteBudgetUseCase', () => {
  let budgetRepository: InMemoryBudgetRepository;
  let useCase: DeleteBudgetUseCase;

  beforeEach(async () => {
    budgetRepository = new InMemoryBudgetRepository();
    await budgetRepository.create(budget);
    useCase = new DeleteBudgetUseCase(budgetRepository);
  });

  it('deletes a budget owned by the user', async () => {
    await useCase.execute({ userId: USER_ID, id: 'b1' });

    expect(await budgetRepository.findById('b1')).toBeNull();
  });

  it('throws and keeps the budget when it belongs to another user', async () => {
    await expect(useCase.execute({ userId: 'user-2', id: 'b1' })).rejects.toThrow(BudgetNotFoundError);

    expect(await budgetRepository.findById('b1')).toEqual(budget);
  });

  it('throws when the budget does not exist', async () => {
    await expect(useCase.execute({ userId: USER_ID, id: 'missing' })).rejects.toThrow(BudgetNotFoundError);
  });
});
