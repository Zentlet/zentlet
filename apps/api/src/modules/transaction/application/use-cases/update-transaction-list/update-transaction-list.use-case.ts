import { Injectable } from '@nestjs/common';

import { TransactionListForbiddenError, TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { canManage } from '../../../domain/transaction-list/transaction-list-role.policy';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { UpdateTransactionListInput } from './update-transaction-list.input';

@Injectable()
export class UpdateTransactionListUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
  ) {}

  async execute(input: UpdateTransactionListInput): Promise<void> {
    const membership = await this.transactionListMemberRepository.find(input.listId, input.userId);
    if (!membership) {
      throw new TransactionListNotFoundError(input.listId);
    }
    if (!canManage(membership.role)) {
      throw new TransactionListForbiddenError(input.listId);
    }

    const result = await this.transactionListRepository.updateAsOwner(input.listId, input.userId, input.changes);
    if (result === 'not_owner') {
      throw new TransactionListForbiddenError(input.listId);
    }
  }
}
