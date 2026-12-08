import { describe, expect, it } from 'vitest';

import {
  TransactionListCurrencyMismatchError,
  TransactionListForbiddenError,
  TransactionListNotFoundError,
  TransactionListTransactionNotFoundError,
} from '../../../domain/transaction-list.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { AssignTransactionListEntriesUseCase } from './assign-transaction-list-entries.use-case';

function setup(currency = 'PEN') {
  const world = buildInMemoryTransactionWorld();
  const list = world.seedSharedList({ ownerId: 'owner-1', currency, members: [['editor-1', 'editor'], ['viewer-1', 'viewer']] });
  const useCase = new AssignTransactionListEntriesUseCase(world.lists, world.members, world.accountCurrency);
  return { world, list, useCase };
}

describe('AssignTransactionListEntriesUseCase', () => {
  it("moves the contributor's own transactions into the list, counting duplicates once", async () => {
    const { world, list, useCase } = setup();
    const first = world.seedTransaction({ userId: 'editor-1', listId: 'elsewhere' });
    const second = world.seedTransaction({ userId: 'editor-1', listId: 'elsewhere' });

    const assigned = await useCase.execute({ userId: 'editor-1', listId: list.id, transactionIds: [first.id, second.id, first.id] });

    expect(assigned).toBe(2);
    expect((await world.transactions.findById(first.id))?.listId).toBe(list.id);
    expect((await world.transactions.findById(second.id))?.listId).toBe(list.id);
  });

  it('forbids a viewer', async () => {
    const { world, list, useCase } = setup();
    const own = world.seedTransaction({ userId: 'viewer-1', listId: 'elsewhere' });

    await expect(useCase.execute({ userId: 'viewer-1', listId: list.id, transactionIds: [own.id] })).rejects.toThrow(
      TransactionListForbiddenError,
    );
  });

  it('refuses a non-member as not found', async () => {
    const { world, list, useCase } = setup();
    const own = world.seedTransaction({ userId: 'stranger', listId: 'elsewhere' });

    await expect(useCase.execute({ userId: 'stranger', listId: list.id, transactionIds: [own.id] })).rejects.toThrow(
      TransactionListNotFoundError,
    );
  });

  it("rejects a shared list whose currency differs from the caller's account currency", async () => {
    const { world, list, useCase } = setup('USD');
    const own = world.seedTransaction({ userId: 'editor-1', listId: 'elsewhere' });

    await expect(useCase.execute({ userId: 'editor-1', listId: list.id, transactionIds: [own.id] })).rejects.toThrow(
      TransactionListCurrencyMismatchError,
    );
  });

  it("skips the currency check for the caller's own private list", async () => {
    const { world, useCase } = setup();
    world.accountCurrency.seedAccountCurrency('editor-1', 'USD');
    const privateList = await world.lists.ensurePrivateList('editor-1');
    world.accountCurrency.seedAccountCurrency('editor-1', 'EUR');
    const own = world.seedTransaction({ userId: 'editor-1', listId: 'elsewhere' });

    await expect(useCase.execute({ userId: 'editor-1', listId: privateList.id, transactionIds: [own.id] })).resolves.toBe(1);
  });

  it("rejects the whole batch when any id is not the caller's", async () => {
    const { world, list, useCase } = setup();
    const own = world.seedTransaction({ userId: 'editor-1', listId: 'elsewhere' });
    const strangers = world.seedTransaction({ userId: 'stranger', listId: 'elsewhere' });

    await expect(useCase.execute({ userId: 'editor-1', listId: list.id, transactionIds: [own.id, strangers.id] })).rejects.toThrow(
      TransactionListTransactionNotFoundError,
    );
    expect((await world.transactions.findById(own.id))?.listId).toBe('elsewhere');
  });
});
