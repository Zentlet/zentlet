import type { TransactionListEntry } from '../../../domain/transaction-list/transaction-list-activity';

export type ListTransactionListEntriesOutput = {
  entries: TransactionListEntry[];
  nextCursor: string | null;
};
