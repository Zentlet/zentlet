import { describe, expect, it } from 'vitest';

import { TransactionListForbiddenError, TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { ListTransactionListInvitesUseCase } from './list-transaction-list-invites.use-case';

function setup() {
  const world = buildInMemoryTransactionWorld();
  const list = world.seedSharedList({ ownerId: 'owner-1', members: [['editor-1', 'editor']] });
  return { world, list, useCase: new ListTransactionListInvitesUseCase(world.invites, world.members) };
}

describe('ListTransactionListInvitesUseCase', () => {
  it('returns only usable invites to the owner', async () => {
    const { world, list, useCase } = setup();
    const activeId = world.seedInvite({ listId: list.id, token: 'active-token-00001' });
    world.seedInvite({ listId: list.id, token: 'revoked-token-0001', revokedAt: new Date('2026-01-02') });
    world.seedInvite({ listId: list.id, token: 'expired-token-0001', expiresAt: new Date('2020-01-01') });

    const invites = await useCase.execute({ userId: 'owner-1', listId: list.id });

    expect(invites.map((invite) => invite.id)).toEqual([activeId]);
  });

  it('forbids a member who is not the owner', async () => {
    const { list, useCase } = setup();

    await expect(useCase.execute({ userId: 'editor-1', listId: list.id })).rejects.toThrow(TransactionListForbiddenError);
  });

  it('refuses a non-member as not found', async () => {
    const { list, useCase } = setup();

    await expect(useCase.execute({ userId: 'stranger', listId: list.id })).rejects.toThrow(TransactionListNotFoundError);
  });
});
