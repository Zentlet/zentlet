import { describe, expect, it } from 'vitest';

import { TransactionNotFoundError } from '../../../domain/transaction/transaction.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { GetTransactionUseCase } from './get-transaction.use-case';

describe('GetTransactionUseCase', () => {
  it("returns the caller's own transaction", async () => {
    const world = buildInMemoryTransactionWorld();
    const own = world.seedTransaction({ userId: 'user-1', listId: 'list-1' });

    const transaction = await new GetTransactionUseCase(world.transactions).execute({ id: own.id, userId: 'user-1' });

    expect(transaction).toEqual(own);
  });

  it("refuses another user's transaction as not found", async () => {
    const world = buildInMemoryTransactionWorld();
    const strangers = world.seedTransaction({ userId: 'user-2', listId: 'list-2' });

    await expect(new GetTransactionUseCase(world.transactions).execute({ id: strangers.id, userId: 'user-1' })).rejects.toThrow(
      TransactionNotFoundError,
    );
  });
});
