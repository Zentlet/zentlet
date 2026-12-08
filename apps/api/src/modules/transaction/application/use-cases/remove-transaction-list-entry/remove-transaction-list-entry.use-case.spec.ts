import { describe, expect, it } from 'vitest';

import {
  TransactionListForbiddenError,
  TransactionListNotFoundError,
  TransactionListTransactionNotFoundError,
} from '../../../domain/transaction-list.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { RemoveTransactionListEntryUseCase } from './remove-transaction-list-entry.use-case';

function setup() {
  const world = buildInMemoryTransactionWorld();
  const list = world.seedSharedList({ ownerId: 'owner-1', members: [['editor-1', 'editor']] });
  return { world, list, useCase: new RemoveTransactionListEntryUseCase(world.lists, world.members) };
}

describe('RemoveTransactionListEntryUseCase', () => {
  it("returns the author's own entry to the author's private list", async () => {
    const { world, list, useCase } = setup();
    const entry = world.seedTransaction({ userId: 'editor-1', listId: list.id });

    await useCase.execute({ userId: 'editor-1', listId: list.id, transactionId: entry.id });

    expect((await world.transactions.findById(entry.id))?.listId).toBe((await world.lists.findPrivateList('editor-1'))?.id);
  });

  it("lets the owner return another member's entry to that member's private list", async () => {
    const { world, list, useCase } = setup();
    const entry = world.seedTransaction({ userId: 'editor-1', listId: list.id });

    await useCase.execute({ userId: 'owner-1', listId: list.id, transactionId: entry.id });

    expect((await world.transactions.findById(entry.id))?.listId).toBe((await world.lists.findPrivateList('editor-1'))?.id);
  });

  it("forbids an editor from removing someone else's entry", async () => {
    const { world, list, useCase } = setup();
    const entry = world.seedTransaction({ userId: 'owner-1', listId: list.id });

    await expect(useCase.execute({ userId: 'editor-1', listId: list.id, transactionId: entry.id })).rejects.toThrow(
      TransactionListForbiddenError,
    );
    expect((await world.transactions.findById(entry.id))?.listId).toBe(list.id);
  });

  it('forbids removing an entry from a private list', async () => {
    const { world, useCase } = setup();
    const privateList = await world.lists.ensurePrivateList('owner-1');
    const entry = world.seedTransaction({ userId: 'owner-1', listId: privateList.id });

    await expect(useCase.execute({ userId: 'owner-1', listId: privateList.id, transactionId: entry.id })).rejects.toThrow(
      TransactionListForbiddenError,
    );
  });

  it('rejects a transaction that is not in the list', async () => {
    const { world, list, useCase } = setup();
    const elsewhere = world.seedTransaction({ userId: 'owner-1', listId: 'elsewhere' });

    await expect(useCase.execute({ userId: 'owner-1', listId: list.id, transactionId: elsewhere.id })).rejects.toThrow(
      TransactionListTransactionNotFoundError,
    );
  });

  it('refuses a non-member as not found', async () => {
    const { world, list, useCase } = setup();
    const entry = world.seedTransaction({ userId: 'owner-1', listId: list.id });

    await expect(useCase.execute({ userId: 'stranger', listId: list.id, transactionId: entry.id })).rejects.toThrow(
      TransactionListNotFoundError,
    );
  });

  it("re-checks at write time: a stale owner read cannot remove another member's entry once ownership moved", async () => {
    const { world, list, useCase } = setup();
    const entry = world.seedTransaction({ userId: 'editor-1', listId: list.id });
    world.store.lists.set(list.id, { ...list, ownerId: 'editor-1' });

    await expect(useCase.execute({ userId: 'owner-1', listId: list.id, transactionId: entry.id })).rejects.toThrow(
      TransactionListForbiddenError,
    );
    expect((await world.transactions.findById(entry.id))?.listId).toBe(list.id);
  });
});
