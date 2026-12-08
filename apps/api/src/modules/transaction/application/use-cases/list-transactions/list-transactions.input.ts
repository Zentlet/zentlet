import type { TransactionType } from '../../../domain/transaction/transaction';

export type ListTransactionsInput = {
  userId: string;
  type?: TransactionType;
  categoryId?: string;
  listId?: string;
  from?: Date;
  before?: Date;
  search?: string;
  cursor?: string;
  limit: number;
};
