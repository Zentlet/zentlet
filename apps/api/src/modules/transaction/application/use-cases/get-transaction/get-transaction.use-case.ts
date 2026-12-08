import { Injectable } from '@nestjs/common';

import type { Transaction } from '../../../domain/transaction/transaction';
import { TransactionRepository } from '../../../domain/transaction/transaction.repository';
import { TransactionNotFoundError } from '../../../domain/transaction/transaction.errors';
import type { GetTransactionInput } from './get-transaction.input';

@Injectable()
export class GetTransactionUseCase {
  constructor(private readonly transactionRepository: TransactionRepository) {}

  async execute(input: GetTransactionInput): Promise<Transaction> {
    const transaction = await this.transactionRepository.findOwned(input.id, input.userId);
    if (!transaction) {
      throw new TransactionNotFoundError(input.id);
    }
    return transaction;
  }
}
