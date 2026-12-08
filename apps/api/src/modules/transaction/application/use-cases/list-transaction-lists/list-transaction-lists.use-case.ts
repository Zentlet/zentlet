import { Injectable } from '@nestjs/common';

import type { TransactionListOverview } from '../../../domain/transaction-list/transaction-list-activity';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';

@Injectable()
export class ListTransactionListsUseCase {
  constructor(private readonly transactionListRepository: TransactionListRepository) {}

  async execute(userId: string): Promise<TransactionListOverview[]> {
    await this.transactionListRepository.ensurePrivateList(userId);
    return this.transactionListRepository.findOverviews(userId);
  }
}
