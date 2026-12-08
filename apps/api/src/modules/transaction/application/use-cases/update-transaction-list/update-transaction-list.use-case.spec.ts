import { describe, expect, it } from 'vitest';

import { TransactionListForbiddenError, TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { UpdateTransactionListUseCase } from './update-transaction-list.use-case';

function setup() {
  const world = buildInMemoryTransactionWorld();
  const list = world.seedSharedList({ ownerId: 'owner-1', name: 'Team', members: [['editor-1', 'editor']] });
  return { world, list, useCase: new UpdateTransactionListUseCase(world.lists, world.members) };
}

describe('UpdateTransactionListUseCase', () => {
  it("applies the owner's changes", async () => {
    const { world, list, useCase } = setup();

    await useCase.execute({ userId: 'owner-1', listId: list.id, changes: { name: 'Renamed', description: 'Notes' } });

    expect(await world.lists.findById(list.id)).toMatchObject({ name: 'Renamed', description: 'Notes' });
  });

  it('forbids an editor', async () => {
    const { list, useCase } = setup();

    await expect(useCase.execute({ userId: 'editor-1', listId: list.id, changes: { name: 'X' } })).rejects.toThrow(
      TransactionListForbiddenError,
    );
  });

  it('refuses a non-member as not found', async () => {
    const { list, useCase } = setup();

    await expect(useCase.execute({ userId: 'stranger', listId: list.id, changes: { name: 'X' } })).rejects.toThrow(
      TransactionListNotFoundError,
    );
  });

  it("forbids editing the owner's private list", async () => {
    const { world, useCase } = setup();
    const privateList = await world.lists.ensurePrivateList('owner-1');

    await expect(useCase.execute({ userId: 'owner-1', listId: privateList.id, changes: { name: 'X' } })).rejects.toThrow(
      TransactionListForbiddenError,
    );
  });

  it('re-checks ownership at write time: a stale owner membership read cannot edit a list whose ownership moved', async () => {
    const { world, list, useCase } = setup();
    world.store.lists.set(list.id, { ...list, ownerId: 'editor-1' });

    await expect(useCase.execute({ userId: 'owner-1', listId: list.id, changes: { name: 'Stale' } })).rejects.toThrow(
      TransactionListForbiddenError,
    );
    expect((await world.lists.findById(list.id))?.name).toBe('Team');
  });
});
