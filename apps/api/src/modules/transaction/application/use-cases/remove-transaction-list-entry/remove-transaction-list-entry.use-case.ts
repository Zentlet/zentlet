import { Injectable } from '@nestjs/common';

import {
  TransactionListForbiddenError,
  TransactionListNotFoundError,
  TransactionListTransactionNotFoundError,
} from '../../../domain/transaction-list.errors';
import { canRemoveEntry } from '../../../domain/transaction-list/transaction-list-role.policy';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { RemoveTransactionListEntryInput } from './remove-transaction-list-entry.input';

@Injectable()
export class RemoveTransactionListEntryUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
  ) {}

  async execute(input: RemoveTransactionListEntryInput): Promise<void> {
    const membership = await this.transactionListMemberRepository.find(input.listId, input.userId);
    if (!membership) {
      throw new TransactionListNotFoundError(input.listId);
    }

    const authorId = await this.transactionListRepository.findEntryAuthorId(input.listId, input.transactionId);
    if (!authorId) {
      throw new TransactionListTransactionNotFoundError(input.listId);
    }
    if (!canRemoveEntry(membership.role, authorId === input.userId)) {
      throw new TransactionListForbiddenError(input.listId);
    }

    const result = await this.transactionListRepository.unassignAsMember(input.listId, input.userId, input.transactionId);
    if (result === 'not_allowed') {
      throw new TransactionListForbiddenError(input.listId);
    }
  }
}
