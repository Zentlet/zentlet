import { Injectable } from '@nestjs/common';

import { TransactionRepository } from '../../../domain/transaction/transaction.repository';
import type { SummarizeTransactionsByCategoryInput } from './summarize-transactions-by-category.input';
import type { SummarizeTransactionsByCategoryOutput } from './summarize-transactions-by-category.output';

@Injectable()
export class SummarizeTransactionsByCategoryUseCase {
  constructor(private readonly transactionRepository: TransactionRepository) {}

  async execute(input: SummarizeTransactionsByCategoryInput): Promise<SummarizeTransactionsByCategoryOutput> {
    const [summary, presentIds] = await Promise.all([
      this.transactionRepository.summarizeByCategory({
        userId: input.userId,
        listId: input.listId,
        from: input.from,
        before: input.before,
      }),
      this.transactionRepository.findExistingIds(input.userId, input.transactionIdsToCheck),
    ]);
    return { ...summary, presentIds };
  }
}
