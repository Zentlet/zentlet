import { Injectable } from '@nestjs/common';

import {
  TransactionListForbiddenError,
  TransactionListMembershipNotFoundError,
  TransactionListNotFoundError,
} from '../../../domain/transaction-list.errors';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { TransferTransactionListOwnershipInput } from './transfer-transaction-list-ownership.input';

@Injectable()
export class TransferTransactionListOwnershipUseCase {
  constructor(private readonly transactionListMemberRepository: TransactionListMemberRepository) {}

  async execute(input: TransferTransactionListOwnershipInput): Promise<void> {
    const membership = await this.transactionListMemberRepository.find(input.listId, input.userId);
    if (!membership) {
      throw new TransactionListNotFoundError(input.listId);
    }
    if (membership.role !== 'owner') {
      throw new TransactionListForbiddenError(input.listId);
    }

    const target = await this.transactionListMemberRepository.find(input.listId, input.newOwnerId);
    if (!target) {
      throw new TransactionListMembershipNotFoundError(input.listId, input.newOwnerId);
    }
    if (target.role === 'owner') {
      throw new TransactionListForbiddenError(input.listId);
    }

    // `membership`/`target` were read moments ago: re-check ownership atomically with
    // the write, since a concurrent transfer could have moved it since.
    const result = await this.transactionListMemberRepository.transferOwnership(input.listId, input.userId, input.newOwnerId);
    if (result === 'not_current_owner') {
      throw new TransactionListForbiddenError(input.listId);
    }
  }
}
