import { Injectable } from '@nestjs/common';

import { decodeFeedCursor, encodeFeedCursor } from '../../../domain/transaction/feed-cursor';
import type { FeedCursor } from '../../../domain/transaction/transaction';
import { InvalidTransactionCursorError } from '../../../domain/transaction/transaction.errors';
import { TransactionListNotFoundError } from '../../../domain/transaction-list.errors';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { ListTransactionListEntriesInput } from './list-transaction-list-entries.input';
import type { ListTransactionListEntriesOutput } from './list-transaction-list-entries.output';

@Injectable()
export class ListTransactionListEntriesUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
  ) {}

  async execute(input: ListTransactionListEntriesInput): Promise<ListTransactionListEntriesOutput> {
    const membership = await this.transactionListMemberRepository.find(input.listId, input.userId);
    if (!membership) {
      throw new TransactionListNotFoundError(input.listId);
    }

    const after = this.decodeCursor(input.cursor);
    const rowsIncludingOneLookahead = await this.transactionListRepository.findEntries(input.listId, after, input.limit + 1);
    const entries = rowsIncludingOneLookahead.slice(0, input.limit);
    const lastEntry = entries[entries.length - 1];
    const hasNextPage = rowsIncludingOneLookahead.length > input.limit && lastEntry !== undefined;
    return { entries, nextCursor: hasNextPage ? encodeFeedCursor(lastEntry) : null };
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
