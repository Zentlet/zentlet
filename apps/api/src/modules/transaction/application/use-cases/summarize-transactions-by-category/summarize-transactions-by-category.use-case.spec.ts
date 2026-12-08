import { describe, expect, it } from 'vitest';

import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { SummarizeTransactionsByCategoryUseCase } from './summarize-transactions-by-category.use-case';

const USER_ID = 'user-1';

describe('SummarizeTransactionsByCategoryUseCase', () => {
  it('totals by type and category within [from, before) and the requested list, for the caller only', async () => {
    const world = buildInMemoryTransactionWorld();
    world.seedTransaction({ userId: USER_ID, listId: 'a', categoryId: 'food', amount: 10, transactionDate: new Date('2026-01-01') });
    world.seedTransaction({ userId: USER_ID, listId: 'a', categoryId: 'pay', amount: 50, type: 'income', transactionDate: new Date('2026-01-31') });
    world.seedTransaction({ userId: USER_ID, listId: 'a', categoryId: 'food', amount: 99, transactionDate: new Date('2026-02-01') });
    world.seedTransaction({ userId: USER_ID, listId: 'b', categoryId: 'food', amount: 7, transactionDate: new Date('2026-01-15') });
    world.seedTransaction({ userId: 'user-2', listId: 'a', categoryId: 'food', amount: 1000, transactionDate: new Date('2026-01-15') });

    const summary = await new SummarizeTransactionsByCategoryUseCase(world.transactions).execute({
      userId: USER_ID,
      listId: 'a',
      from: new Date('2026-01-01'),
      before: new Date('2026-02-01'),
      transactionIdsToCheck: [],
    });

    expect(summary).toEqual({
      count: 2,
      expenseTotal: 10,
      incomeTotal: 50,
      byCategory: { food: { expense: 10, income: 0 }, pay: { expense: 0, income: 50 } },
      presentIds: [],
    });
  });

  it("reports only the requested ids that exist and belong to the caller", async () => {
    const world = buildInMemoryTransactionWorld();
    const own = world.seedTransaction({ userId: USER_ID, listId: 'a' });
    const strangers = world.seedTransaction({ userId: 'user-2', listId: 'a' });

    const summary = await new SummarizeTransactionsByCategoryUseCase(world.transactions).execute({
      userId: USER_ID,
      transactionIdsToCheck: [own.id, strangers.id, 'missing'],
    });

    expect(summary.presentIds).toEqual([own.id]);
  });
});
