import type { TransactionListOverview } from '../../../domain/transaction-list/transaction-list-activity';

export type CreateTransactionListOutput = {
  list: TransactionListOverview;
  created: boolean;
};
