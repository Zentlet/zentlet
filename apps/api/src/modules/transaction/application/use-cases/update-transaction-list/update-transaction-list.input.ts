import type { TransactionListChanges } from '../../../domain/transaction-list/transaction-list';

export type UpdateTransactionListInput = {
  userId: string;
  listId: string;
  changes: TransactionListChanges;
};
