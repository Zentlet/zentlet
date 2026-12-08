import type { TransactionList, TransactionListRole } from '../../../domain/transaction-list/transaction-list';
import type { TransactionListBreakdown } from '../../../domain/transaction-list/transaction-list-activity';

export type GetTransactionListOutput = {
  list: TransactionList;
  role: TransactionListRole;
  breakdown: TransactionListBreakdown;
};
