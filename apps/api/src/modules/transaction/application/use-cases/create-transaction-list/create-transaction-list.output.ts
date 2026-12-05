import type { TransactionList } from '../../../domain/transaction-list/transaction-list';

export type CreateTransactionListOutput = {
  list: TransactionList;
  created: boolean;
};
