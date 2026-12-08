import { describe, expect, it } from 'vitest';

import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { ListTransactionListsUseCase } from './list-transaction-lists.use-case';

describe('ListTransactionListsUseCase', () => {
  it("creates the caller's private list on first use and returns it first", async () => {
    const world = buildInMemoryTransactionWorld();
    const shared = world.seedSharedList({ ownerId: 'user-1' });
    const useCase = new ListTransactionListsUseCase(world.lists);

    const first = await useCase.execute('user-1');
    const second = await useCase.execute('user-1');

    expect(first.map((list) => list.privateOwnerId)).toEqual(['user-1', null]);
    expect(first[1]?.id).toBe(shared.id);
    expect(second.map((list) => list.id)).toEqual(first.map((list) => list.id));
  });

  it('skips archived lists and lists the caller is not a member of', async () => {
    const world = buildInMemoryTransactionWorld();
    const archived = world.seedSharedList({ ownerId: 'user-1' });
    world.lists.archive(archived.id);
    world.seedSharedList({ ownerId: 'user-2' });

    const lists = await new ListTransactionListsUseCase(world.lists).execute('user-1');

    expect(lists).toHaveLength(1);
    expect(lists[0]?.privateOwnerId).toBe('user-1');
  });
});
