import { describe, expect, it } from 'vitest';

import { TransactionListForbiddenError, TransactionListInviteEmailFailedError } from '../../../domain/transaction-list.errors';
import { hashInviteToken } from '../../../domain/transaction-list-invite/invite-token';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { InviteToTransactionListUseCase } from '../invite-to-transaction-list/invite-to-transaction-list.use-case';
import { EmailTransactionListInviteUseCase } from './email-transaction-list-invite.use-case';

function setup() {
  const world = buildInMemoryTransactionWorld();
  const list = world.seedSharedList({ ownerId: 'owner-1', name: 'Team', members: [['editor-1', 'editor']] });
  const inviteToTransactionList = new InviteToTransactionListUseCase(world.invites, world.lists, world.members);
  const useCase = new EmailTransactionListInviteUseCase(inviteToTransactionList, world.invites, world.lists, world.inviteMailer);
  const input = { userId: 'owner-1', inviterName: 'Olivia', listId: list.id, role: 'viewer' as const, email: 'friend@example.com', locale: 'en' as const };
  return { world, list, useCase, input };
}

describe('EmailTransactionListInviteUseCase', () => {
  it('creates an invite for the address and emails a token that resolves to that invite', async () => {
    const { world, useCase, input } = setup();

    const invite = await useCase.execute(input);

    expect(invite).toMatchObject({ email: 'friend@example.com', role: 'viewer' });
    const [sentEmail] = world.inviteMailer.sent;
    expect(sentEmail).toMatchObject({ to: 'friend@example.com', inviterName: 'Olivia', listName: 'Team', locale: 'en' });
    expect((await world.invites.findByTokenHash(hashInviteToken(sentEmail?.token ?? '')))?.id).toBe(invite.id);
  });

  it('revokes the invite and fails when the email cannot be sent', async () => {
    const { world, list, useCase, input } = setup();
    world.inviteMailer.deliverySucceeds = false;

    await expect(useCase.execute(input)).rejects.toThrow(TransactionListInviteEmailFailedError);
    expect(await world.invites.findActive(list.id, new Date())).toEqual([]);
  });

  it('forbids a member who is not the owner and sends nothing', async () => {
    const { world, useCase, input } = setup();

    await expect(useCase.execute({ ...input, userId: 'editor-1' })).rejects.toThrow(TransactionListForbiddenError);
    expect(world.inviteMailer.sent).toEqual([]);
  });
});
