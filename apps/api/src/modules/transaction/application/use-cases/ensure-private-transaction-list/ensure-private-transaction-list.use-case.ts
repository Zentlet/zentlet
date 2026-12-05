import { Injectable } from '@nestjs/common';

import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';

@Injectable()
export class EnsurePrivateTransactionListUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
  ) {}

  async execute(userId: string): Promise<void> {
    await this.transactionListRepository.ensurePrivateList(userId);
  }
}
