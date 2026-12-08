import { describe, expect, it } from 'vitest';
import {
  TransactionListForbiddenError,
  TransactionListMembershipNotFoundError,
  TransactionListNotFoundError,
  TransactionListOwnerCannotLeaveError,
} from '../../../domain/transaction-list.errors';
import { InMemoryTransactionListMemberRepository } from '../../../infrastructure/transaction-list-member/in-memory-transaction-list-member.repository';
import { buildInMemoryTransactionWorld } from '../../../testing/in-memory-transaction-world';
import { RemoveTransactionListMemberUseCase } from './remove-transaction-list-member.use-case';

const OWNER_ID = 'owner-1';
const LIST_ID = 'list-1';

function makeUseCase() {
  const transactionListMemberRepository = new InMemoryTransactionListMemberRepository();
  transactionListMemberRepository.seedMember(LIST_ID, OWNER_ID, 'owner');
  transactionListMemberRepository.seedMember(LIST_ID, 'viewer-1', 'viewer');
  transactionListMemberRepository.seedMember(LIST_ID, 'editor-1', 'editor');

  return { useCase: new RemoveTransactionListMemberUseCase(transactionListMemberRepository), transactionListMemberRepository };
}

describe('RemoveTransactionListMemberUseCase', () => {
  it('lets the owner remove another member', async () => {
    const { useCase, transactionListMemberRepository } = makeUseCase();

    await useCase.execute({ userId: OWNER_ID, listId: LIST_ID, memberId: 'viewer-1' });

    expect(await transactionListMemberRepository.find(LIST_ID, 'viewer-1')).toBeNull();
  });

  it('lets a non-owner member leave on their own', async () => {
    const { useCase, transactionListMemberRepository } = makeUseCase();

    await useCase.execute({ userId: 'editor-1', listId: LIST_ID, memberId: 'editor-1' });

    expect(await transactionListMemberRepository.find(LIST_ID, 'editor-1')).toBeNull();
  });

  it('rejects the owner leaving without transferring ownership first', async () => {
    const { useCase } = makeUseCase();

    await expect(useCase.execute({ userId: OWNER_ID, listId: LIST_ID, memberId: OWNER_ID })).rejects.toThrow(
      TransactionListOwnerCannotLeaveError,
    );
  });

  it('rejects a viewer removing another member', async () => {
    const { useCase } = makeUseCase();

    await expect(
      useCase.execute({ userId: 'viewer-1', listId: LIST_ID, memberId: 'editor-1' }),
    ).rejects.toThrow(TransactionListForbiddenError);
  });

  it('rejects a caller who is not a member', async () => {
    const { useCase } = makeUseCase();

    await expect(
      useCase.execute({ userId: 'stranger', listId: LIST_ID, memberId: 'viewer-1' }),
    ).rejects.toThrow(TransactionListNotFoundError);
  });

  it('rejects removing an unknown target member', async () => {
    const { useCase } = makeUseCase();

    await expect(
      useCase.execute({ userId: OWNER_ID, listId: LIST_ID, memberId: 'missing' }),
    ).rejects.toThrow(TransactionListMembershipNotFoundError);
  });

  it('rejects the write when ownership moved away between the read and the write (stale authority)', async () => {
    const { useCase, transactionListMemberRepository } = makeUseCase();
    const realRemoveAsOwner = transactionListMemberRepository.removeAsOwner.bind(transactionListMemberRepository);
    transactionListMemberRepository.removeAsOwner = async (...args) => {
      await transactionListMemberRepository.transferOwnership(LIST_ID, OWNER_ID, 'editor-1');
      return realRemoveAsOwner(...args);
    };

    await expect(
      useCase.execute({ userId: OWNER_ID, listId: LIST_ID, memberId: 'viewer-1' }),
    ).rejects.toThrow(TransactionListForbiddenError);
  });

  describe("returning the removed member's entries to their private list", () => {
    function setupWorld() {
      const world = buildInMemoryTransactionWorld();
      const list = world.seedSharedList({ ownerId: OWNER_ID, members: [['editor-1', 'editor'], ['viewer-1', 'viewer']] });
      return { world, list, useCase: new RemoveTransactionListMemberUseCase(world.members) };
    }

    it("moves only the removed member's entries when the owner removes them", async () => {
      const { world, list, useCase } = setupWorld();
      const editorsEntry = world.seedTransaction({ userId: 'editor-1', listId: list.id });
      const ownersEntry = world.seedTransaction({ userId: OWNER_ID, listId: list.id });

      await useCase.execute({ userId: OWNER_ID, listId: list.id, memberId: 'editor-1' });

      const editorsPrivateList = await world.lists.findPrivateList('editor-1');
      expect((await world.transactions.findById(editorsEntry.id))?.listId).toBe(editorsPrivateList?.id);
      expect((await world.transactions.findById(ownersEntry.id))?.listId).toBe(list.id);
    });

    it("moves the leaving member's entries when they leave on their own", async () => {
      const { world, list, useCase } = setupWorld();
      const viewersEntry = world.seedTransaction({ userId: 'viewer-1', listId: list.id });

      await useCase.execute({ userId: 'viewer-1', listId: list.id, memberId: 'viewer-1' });

      const viewersPrivateList = await world.lists.findPrivateList('viewer-1');
      expect((await world.transactions.findById(viewersEntry.id))?.listId).toBe(viewersPrivateList?.id);
    });

    it('moves nothing when the removal is refused', async () => {
      const { world, list, useCase } = setupWorld();
      const editorsEntry = world.seedTransaction({ userId: 'editor-1', listId: list.id });

      await expect(useCase.execute({ userId: 'viewer-1', listId: list.id, memberId: 'editor-1' })).rejects.toThrow(
        TransactionListForbiddenError,
      );
      expect((await world.transactions.findById(editorsEntry.id))?.listId).toBe(list.id);
    });
  });
});
