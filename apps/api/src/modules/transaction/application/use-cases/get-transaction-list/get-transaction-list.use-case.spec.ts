import { describe, expect, it } from 'vitest';

import { TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { GetTransactionListUseCase } from './get-transaction-list.use-case';

describe('GetTransactionListUseCase', () => {
  it("returns the list, the caller's role and the breakdown", async () => {
    const world = buildInMemoryTransactionWorld();
    const list = world.seedSharedList({ ownerId: 'owner-1', members: [['viewer-1', 'viewer']] });
    world.seedTransaction({ userId: 'owner-1', listId: list.id, amount: 30 });

    const result = await new GetTransactionListUseCase(world.lists, world.members).execute({ userId: 'viewer-1', listId: list.id });

    expect(result.list).toEqual(list);
    expect(result.role).toBe('viewer');
    expect(result.breakdown).toMatchObject({ count: 1, expenseTotal: 30, incomeTotal: 0, memberCount: 2 });
  });

  it('refuses a caller who is not a member as not found', async () => {
    const world = buildInMemoryTransactionWorld();
    const list = world.seedSharedList({ ownerId: 'owner-1' });

    await expect(new GetTransactionListUseCase(world.lists, world.members).execute({ userId: 'stranger', listId: list.id })).rejects.toThrow(
      TransactionListNotFoundError,
    );
  });
});
