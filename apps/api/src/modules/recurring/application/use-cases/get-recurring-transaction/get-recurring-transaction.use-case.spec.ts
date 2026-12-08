import { describe, expect, it } from 'vitest';

import type { RecurringTransaction } from '../../../domain/recurring-transaction/recurring-transaction';
import { RecurringTransactionNotFoundError } from '../../../domain/recurring.errors';
import { InMemoryRecurringTransactionRepository } from '../../../infrastructure/recurring-transaction/in-memory-recurring-transaction.repository';
import { GetRecurringTransactionUseCase } from './get-recurring-transaction.use-case';

const USER_ID = 'user-1';

function seedTemplate(repository: InMemoryRecurringTransactionRepository): RecurringTransaction {
  const now = new Date();
  const template: RecurringTransaction = {
    id: 'rec-1',
    userId: USER_ID,
    type: 'income',
    amount: 1200,
    description: 'Salary',
    categoryId: 'category-1',
    frequency: 'MONTHLY',
    anchorDate: new Date('2026-09-30T00:00:00.000Z'),
    nextDueDate: new Date('2026-10-30T00:00:00.000Z'),
    createdAt: now,
    updatedAt: now,
  };
  repository.seedTemplate(template, 'list-1');
  return template;
}

describe('GetRecurringTransactionUseCase', () => {
  it('returns an owned series', async () => {
    const repository = new InMemoryRecurringTransactionRepository();
    const template = seedTemplate(repository);
    const useCase = new GetRecurringTransactionUseCase(repository);

    const recurringTransaction = await useCase.execute({ id: template.id, userId: USER_ID });

    expect(recurringTransaction).toEqual(template);
  });

  it('throws when the series does not exist', async () => {
    const useCase = new GetRecurringTransactionUseCase(new InMemoryRecurringTransactionRepository());

    await expect(useCase.execute({ id: 'missing', userId: USER_ID })).rejects.toThrow(RecurringTransactionNotFoundError);
  });

  it('throws when the series belongs to another user', async () => {
    const repository = new InMemoryRecurringTransactionRepository();
    const template = seedTemplate(repository);
    const useCase = new GetRecurringTransactionUseCase(repository);

    await expect(useCase.execute({ id: template.id, userId: 'user-2' })).rejects.toThrow(
      RecurringTransactionNotFoundError,
    );
  });
});
