import { Injectable } from '@nestjs/common';

import { TransactionListForbiddenError, TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { canManage } from '../../../domain/transaction-list/transaction-list-role.policy';
import type { TransactionListInvite } from '../../../domain/transaction-list-invite/transaction-list-invite';
import { TransactionListInviteRepository } from '../../../domain/transaction-list-invite/transaction-list-invite.repository';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { ListTransactionListInvitesInput } from './list-transaction-list-invites.input';

@Injectable()
export class ListTransactionListInvitesUseCase {
  constructor(
    private readonly transactionListInviteRepository: TransactionListInviteRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
  ) {}

  async execute(input: ListTransactionListInvitesInput, now = new Date()): Promise<TransactionListInvite[]> {
    const membership = await this.transactionListMemberRepository.find(input.listId, input.userId);
    if (!membership) {
      throw new TransactionListNotFoundError(input.listId);
    }
    if (!canManage(membership.role)) {
      throw new TransactionListForbiddenError(input.listId);
    }

    return this.transactionListInviteRepository.findActive(input.listId, now);
  }
}
