import { describe, expect, it } from 'vitest';

import { TransactionListInviteInvalidError } from '../../../domain/transaction-list.errors';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { PreviewTransactionListInviteUseCase } from './preview-transaction-list-invite.use-case';

const TOKEN = 'invite-token-123456';
const NOW = new Date('2026-06-01T00:00:00.000Z');

function setup() {
  const world = buildInMemoryTransactionWorld();
  const list = world.seedSharedList({ ownerId: 'owner-1', name: 'Team', members: [['editor-1', 'editor']] });
  world.seedProfile('owner-1', 'Olivia');
  return { world, list, useCase: new PreviewTransactionListInviteUseCase(world.invites, world.members) };
}

describe('PreviewTransactionListInviteUseCase', () => {
  it('describes the list behind a usable invite to a non-member', async () => {
    const { world, list, useCase } = setup();
    world.seedInvite({ listId: list.id, token: TOKEN, role: 'viewer' });

    const { invite, isMember } = await useCase.execute({ userId: 'joiner', token: TOKEN }, NOW);

    expect(isMember).toBe(false);
    expect(invite.role).toBe('viewer');
    expect(invite.list).toEqual({ id: list.id, name: 'Team', icon: '👥', color: '#D6E8F7', currency: 'PEN', ownerName: 'Olivia', memberCount: 2 });
  });

  it('still describes a spent invite to someone who is already a member', async () => {
    const { world, list, useCase } = setup();
    world.seedInvite({ listId: list.id, token: TOKEN, acceptedAt: new Date('2026-01-02') });

    const { isMember } = await useCase.execute({ userId: 'editor-1', token: TOKEN }, NOW);

    expect(isMember).toBe(true);
  });

  it('rejects an expired invite for a non-member and an unknown token', async () => {
    const { world, list, useCase } = setup();
    world.seedInvite({ listId: list.id, token: TOKEN, expiresAt: new Date('2026-01-01') });

    await expect(useCase.execute({ userId: 'joiner', token: TOKEN }, NOW)).rejects.toThrow(TransactionListInviteInvalidError);
    await expect(useCase.execute({ userId: 'joiner', token: 'unknown-token-00001' }, NOW)).rejects.toThrow(TransactionListInviteInvalidError);
  });
});
