import { Injectable } from '@nestjs/common';

import { decodeFeedCursor, encodeFeedCursor } from '../../../domain/transaction/feed-cursor';
import type { FeedCursor } from '../../../domain/transaction/transaction';
import { TransactionRepository } from '../../../domain/transaction/transaction.repository';
import { InvalidTransactionCursorError } from '../../../domain/transaction/transaction.errors';
import type { ListTransactionsInput } from './list-transactions.input';
import type { ListTransactionsOutput } from './list-transactions.output';

@Injectable()
export class ListTransactionsUseCase {
  constructor(private readonly transactionRepository: TransactionRepository) {}

  async execute(input: ListTransactionsInput): Promise<ListTransactionsOutput> {
    const after = this.decodeCursor(input.cursor);
    const rowsIncludingOneLookahead = await this.transactionRepository.findFeed(
      {
        userId: input.userId,
        type: input.type,
        categoryId: input.categoryId,
        listId: input.listId,
        from: input.from,
        before: input.before,
        search: input.search,
      },
      after,
      input.limit + 1,
    );

    const transactions = rowsIncludingOneLookahead.slice(0, input.limit);
    const lastTransaction = transactions[transactions.length - 1];
    const hasNextPage = rowsIncludingOneLookahead.length > input.limit && lastTransaction !== undefined;
    return { transactions, nextCursor: hasNextPage ? encodeFeedCursor(lastTransaction) : null };
  }

  private decodeCursor(cursor: string | undefined): FeedCursor | null {
    if (!cursor) {
      return null;
    }
    const decoded = decodeFeedCursor(cursor);
    if (!decoded) {
      throw new InvalidTransactionCursorError();
    }
    return decoded;
  }
}
