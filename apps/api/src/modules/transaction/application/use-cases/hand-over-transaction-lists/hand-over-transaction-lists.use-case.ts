import { Injectable } from '@nestjs/common';
import { pickSuccessor } from '../../../domain/transaction-list-member/transaction-list-succession.policy';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import type { HandOverTransactionListsOutput } from './hand-over-transaction-lists.output';

@Injectable()
export class HandOverTransactionListsUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
  ) {}

  /**
   * Gives each shared list the owner leaves behind to its next member, and deletes (with its
   * transactions) the ones nobody else belongs to. The owner's private list is left alone.
   */
  async execute(ownerId: string): Promise<HandOverTransactionListsOutput> {
    const output: HandOverTransactionListsOutput = {
      handedOver: [],
      deletedListIds: [],
    };

    for (const listId of await this.transactionListRepository.findOwnedIds(
      ownerId,
    )) {
      const list = await this.transactionListRepository.findById(listId);
      if (!list || list.privateOwnerId !== null) continue;

      const members =
        await this.transactionListMemberRepository.findAll(listId);
      const successor = pickSuccessor(members, ownerId);

      if (!successor) {
        await this.transactionListRepository.deleteWithTransactions(listId);
        output.deletedListIds.push(listId);
        continue;
      }

      await this.transactionListMemberRepository.transferOwnership(
        listId,
        ownerId,
        successor.userId,
      );
      output.handedOver.push({
        listId,
        listName: list.name,
        newOwnerId: successor.userId,
      });
    }

    return output;
  }
}
