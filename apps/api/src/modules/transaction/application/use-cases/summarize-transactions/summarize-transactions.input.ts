import type { TransactionType } from '../../../domain/transaction/transaction';

export type SummarizeTransactionsInput = {
  userId: string;
  type?: TransactionType;
  categoryId?: string;
  listId?: string;
  from?: Date;
  to?: Date;
};
