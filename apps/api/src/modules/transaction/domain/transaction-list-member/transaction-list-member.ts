import type { TransactionListRole } from '../transaction-list/transaction-list';

export type TransactionListMember = {
  listId: string;
  userId: string;
  role: TransactionListRole;
  joinedAt: Date;
};
