import { describe, expect, it } from 'vitest';

import { InvalidTransactionCursorError } from '../../../domain/transaction/transaction.errors';
import { TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { ListTransactionListEntriesUseCase } from './list-transaction-list-entries.use-case';

function setup() {
  const world = buildInMemoryTransactionWorld();
  const list = world.seedSharedList({ ownerId: 'owner-1', members: [['viewer-1', 'viewer']] });
  return { world, list, useCase: new ListTransactionListEntriesUseCase(world.lists, world.members) };
}

describe('ListTransactionListEntriesUseCase', () => {
  it("pages every member's entries in the list, newest first", async () => {
    const { world, list, useCase } = setup();
    const newest = world.seedTransaction({ userId: 'owner-1', listId: list.id, transactionDate: new Date('2026-01-03') });
    const middle = world.seedTransaction({ userId: 'viewer-1', listId: list.id, transactionDate: new Date('2026-01-02') });
    const oldest = world.seedTransaction({ userId: 'owner-1', listId: list.id, transactionDate: new Date('2026-01-01') });

    const firstPage = await useCase.execute({ userId: 'viewer-1', listId: list.id, limit: 2 });
    const secondPage = await useCase.execute({ userId: 'viewer-1', listId: list.id, limit: 2, cursor: firstPage.nextCursor ?? undefined });

    expect(firstPage.entries.map((entry) => entry.id)).toEqual([newest.id, middle.id]);
    expect(secondPage.entries.map((entry) => entry.id)).toEqual([oldest.id]);
    expect(secondPage.nextCursor).toBeNull();
  });

  it('rejects a cursor that does not decode', async () => {
    const { list, useCase } = setup();

    await expect(useCase.execute({ userId: 'owner-1', listId: list.id, limit: 2, cursor: 'garbage' })).rejects.toThrow(
      InvalidTransactionCursorError,
    );
  });

  it('refuses a non-member as not found', async () => {
    const { list, useCase } = setup();

    await expect(useCase.execute({ userId: 'stranger', listId: list.id, limit: 2 })).rejects.toThrow(TransactionListNotFoundError);
  });
});
