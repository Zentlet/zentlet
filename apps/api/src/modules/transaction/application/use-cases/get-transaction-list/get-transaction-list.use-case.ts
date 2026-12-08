import { Injectable } from '@nestjs/common';

import { TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { GetTransactionListInput } from './get-transaction-list.input';
import type { GetTransactionListOutput } from './get-transaction-list.output';

@Injectable()
export class GetTransactionListUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
  ) {}

  async execute(input: GetTransactionListInput): Promise<GetTransactionListOutput> {
    const membership = await this.transactionListMemberRepository.find(input.listId, input.userId);
    if (!membership) {
      throw new TransactionListNotFoundError(input.listId);
    }

    const list = await this.transactionListRepository.findById(input.listId);
    if (!list) {
      throw new TransactionListNotFoundError(input.listId);
    }

    const breakdown = await this.transactionListRepository.findBreakdown(input.listId);
    return { list, role: membership.role, breakdown };
  }
}
