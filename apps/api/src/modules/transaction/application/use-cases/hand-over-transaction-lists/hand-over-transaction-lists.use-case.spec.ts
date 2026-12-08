import { describe, expect, it } from 'vitest';
import { InMemoryTransactionListRepository } from '../../../infrastructure/transaction-list/in-memory-transaction-list.repository';
import { RecordingTransactionListNotifier } from '../../../infrastructure/transaction-list/recording-transaction-list-notifier';
import { InMemoryTransactionListMemberRepository } from '../../../infrastructure/transaction-list-member/in-memory-transaction-list-member.repository';
import { HandOverTransactionListsUseCase } from './hand-over-transaction-lists.use-case';

const OWNER_ID = 'owner-1';

function build() {
  const lists = new InMemoryTransactionListRepository();
  const members = new InMemoryTransactionListMemberRepository();
  const listNotifier = new RecordingTransactionListNotifier();
  const useCase = new HandOverTransactionListsUseCase(lists, members, listNotifier);

  const seedList = (
    id: string,
    overrides: { privateOwnerId?: string | null; ownerId?: string } = {},
  ) =>
    lists.seedList({
      id,
      ownerId: overrides.ownerId ?? OWNER_ID,
      privateOwnerId: overrides.privateOwnerId ?? null,
      currency: 'PEN',
      name: `List ${id}`,
      icon: '🏠',
      color: '#fff',
      description: null,
    });

  return { lists, members, listNotifier, useCase, seedList };
}

describe('HandOverTransactionListsUseCase', () => {
  it('hands a shared list to its longest-standing editor before any viewer', async () => {
    const { members, useCase, seedList } = build();
    seedList('shared');
    members.seedMember('shared', OWNER_ID, 'owner');
    members.seedMember('shared', 'viewer-1', 'viewer', new Date('2026-01-01'));
    members.seedMember(
      'shared',
      'editor-late',
      'editor',
      new Date('2026-03-01'),
    );
    members.seedMember(
      'shared',
      'editor-early',
      'editor',
      new Date('2026-02-01'),
    );

    const output = await useCase.execute(OWNER_ID);

    expect(output.handedOver).toEqual([
      { listId: 'shared', listName: 'List shared', newOwnerId: 'editor-early' },
    ]);
    expect((await members.find('shared', 'editor-early'))?.role).toBe('owner');
    expect(await members.find('shared', OWNER_ID)).toBeNull();
  });

  it('tells the new owner that the list is now theirs', async () => {
    const { members, listNotifier, useCase, seedList } = build();
    seedList('shared');
    members.seedMember('shared', OWNER_ID, 'owner');
    members.seedMember('shared', 'editor-1', 'editor');

    await useCase.execute(OWNER_ID);

    expect(listNotifier.ownershipReceivedNotices).toEqual([
      { newOwnerId: 'editor-1', notice: { listId: 'shared', listName: 'List shared' } },
    ]);
  });

  it('hands over to a viewer when there is no editor', async () => {
    const { members, useCase, seedList } = build();
    seedList('shared');
    members.seedMember('shared', OWNER_ID, 'owner');
    members.seedMember('shared', 'viewer-1', 'viewer');

    const output = await useCase.execute(OWNER_ID);

    expect(output.handedOver.map((entry) => entry.newOwnerId)).toEqual([
      'viewer-1',
    ]);
  });

  it('deletes a list nobody else belongs to', async () => {
    const { lists, members, useCase, seedList } = build();
    seedList('alone');
    members.seedMember('alone', OWNER_ID, 'owner');

    const output = await useCase.execute(OWNER_ID);

    expect(output.deletedListIds).toEqual(['alone']);
    expect(await lists.findById('alone')).toBeNull();
  });

  it('tells nobody when the list is deleted', async () => {
    const { members, listNotifier, useCase, seedList } = build();
    seedList('alone');
    members.seedMember('alone', OWNER_ID, 'owner');

    await useCase.execute(OWNER_ID);

    expect(listNotifier.ownershipReceivedNotices).toEqual([]);
  });

  it('leaves the private list for the account deletion to remove', async () => {
    const { lists, members, useCase, seedList } = build();
    seedList('private', { privateOwnerId: OWNER_ID });
    members.seedMember('private', OWNER_ID, 'owner');

    const output = await useCase.execute(OWNER_ID);

    expect(output).toEqual({ handedOver: [], deletedListIds: [] });
    expect(await lists.findById('private')).not.toBeNull();
  });

  it('does not touch lists owned by someone else', async () => {
    const { lists, members, useCase, seedList } = build();
    seedList('theirs', { ownerId: 'someone-else' });
    members.seedMember('theirs', 'someone-else', 'owner');
    members.seedMember('theirs', OWNER_ID, 'editor');

    const output = await useCase.execute(OWNER_ID);

    expect(output).toEqual({ handedOver: [], deletedListIds: [] });
    expect(await lists.findById('theirs')).not.toBeNull();
  });

  it('skips a list whose ownership already changed instead of reporting a hand-over', async () => {
    const { members, useCase, seedList } = build();
    seedList('shared');
    members.seedMember('shared', OWNER_ID, 'owner');
    members.seedMember('shared', 'editor-1', 'editor');
    members.transferOwnership = async () => 'not_current_owner';

    const output = await useCase.execute(OWNER_ID);

    expect(output).toEqual({ handedOver: [], deletedListIds: [] });
  });

  it('tells nobody about a list whose ownership already changed', async () => {
    const { members, listNotifier, useCase, seedList } = build();
    seedList('shared');
    members.seedMember('shared', OWNER_ID, 'owner');
    members.seedMember('shared', 'editor-1', 'editor');
    members.transferOwnership = async () => 'not_current_owner';

    await useCase.execute(OWNER_ID);

    expect(listNotifier.ownershipReceivedNotices).toEqual([]);
  });
});
