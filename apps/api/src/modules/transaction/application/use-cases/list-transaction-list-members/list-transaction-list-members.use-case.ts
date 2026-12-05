import { Injectable } from '@nestjs/common';

import { TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { ListTransactionListMembersInput } from './list-transaction-list-members.input';
import type { ListTransactionListMembersOutput } from './list-transaction-list-members.output';

@Injectable()
export class ListTransactionListMembersUseCase {
  constructor(private readonly transactionListMemberRepository: TransactionListMemberRepository) {}

  async execute(input: ListTransactionListMembersInput): Promise<ListTransactionListMembersOutput> {
    const membership = await this.transactionListMemberRepository.find(input.listId, input.userId);
    if (!membership) {
      throw new TransactionListNotFoundError(input.listId);
    }

    const members = await this.transactionListMemberRepository.findAll(input.listId);
    return { members };
  }
}
