import { describe, expect, it } from 'vitest';

import { TransactionListForbiddenError, TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { DeleteTransactionListUseCase } from './delete-transaction-list.use-case';

function setup() {
  const world = buildInMemoryTransactionWorld();
  const list = world.seedSharedList({ ownerId: 'owner-1', members: [['viewer-1', 'viewer']] });
  return { world, list, useCase: new DeleteTransactionListUseCase(world.lists, world.members) };
}

describe('DeleteTransactionListUseCase', () => {
  it('deletes the list, its memberships and its transactions for the owner', async () => {
    const { world, list, useCase } = setup();
    const entry = world.seedTransaction({ userId: 'viewer-1', listId: list.id });

    await useCase.execute({ userId: 'owner-1', listId: list.id });

    expect(await world.lists.findById(list.id)).toBeNull();
    expect(await world.transactions.findById(entry.id)).toBeNull();
    expect(await world.members.findAll(list.id)).toEqual([]);
  });

  it('forbids a viewer', async () => {
    const { list, useCase } = setup();

    await expect(useCase.execute({ userId: 'viewer-1', listId: list.id })).rejects.toThrow(TransactionListForbiddenError);
  });

  it('refuses a non-member as not found', async () => {
    const { list, useCase } = setup();

    await expect(useCase.execute({ userId: 'stranger', listId: list.id })).rejects.toThrow(TransactionListNotFoundError);
  });

  it("forbids deleting the owner's private list", async () => {
    const { world, useCase } = setup();
    const privateList = await world.lists.ensurePrivateList('owner-1');

    await expect(useCase.execute({ userId: 'owner-1', listId: privateList.id })).rejects.toThrow(TransactionListForbiddenError);
    expect(await world.lists.findById(privateList.id)).not.toBeNull();
  });

  it('re-checks ownership at write time: a stale owner membership read cannot delete a list whose ownership moved', async () => {
    const { world, list, useCase } = setup();
    world.store.lists.set(list.id, { ...list, ownerId: 'viewer-1' });

    await expect(useCase.execute({ userId: 'owner-1', listId: list.id })).rejects.toThrow(TransactionListForbiddenError);
    expect(await world.lists.findById(list.id)).not.toBeNull();
  });
});
