import { Injectable } from '@nestjs/common';

import { pickSuccessor } from '../../../domain/transaction-list-member/transaction-list-succession.policy';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import { TransactionListNotifier } from '../../../domain/transaction-list/transaction-list-notifier';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import type { HandOverTransactionListsOutput } from './hand-over-transaction-lists.output';

@Injectable()
export class HandOverTransactionListsUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
    private readonly transactionListNotifier: TransactionListNotifier,
  ) {}

  async execute(ownerId: string): Promise<HandOverTransactionListsOutput> {
    const output: HandOverTransactionListsOutput = {
      handedOver: [],
      deletedListIds: [],
    };

    for (const listId of await this.transactionListRepository.findOwnedIds(ownerId)) {
      await this.handOverOrDisbandSharedList(listId, ownerId, output);
    }

    return output;
  }

  private async handOverOrDisbandSharedList(
    listId: string,
    ownerId: string,
    output: HandOverTransactionListsOutput,
  ): Promise<void> {
    const list = await this.transactionListRepository.findById(listId);
    const isOwnersPrivateList = !list || list.privateOwnerId !== null;
    if (isOwnersPrivateList) {
      return;
    }

    const members = await this.transactionListMemberRepository.findAll(listId);
    const successor = pickSuccessor(members, ownerId);

    if (!successor) {
      await this.transactionListRepository.deleteWithTransactions(listId);
      output.deletedListIds.push(listId);
      return;
    }

    const result = await this.transactionListMemberRepository.transferOwnership(listId, ownerId, successor.userId);
    if (result !== 'transferred') {
      return;
    }

    output.handedOver.push({ listId, listName: list.name, newOwnerId: successor.userId });
    await this.transactionListNotifier.ownershipReceived(successor.userId, { listId, listName: list.name });
  }
}
