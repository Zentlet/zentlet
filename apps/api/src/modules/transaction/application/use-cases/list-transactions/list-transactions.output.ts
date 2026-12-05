import type { Transaction } from '../../../domain/transaction/transaction';

export type ListTransactionsOutput = {
  transactions: Transaction[];
  nextCursor: string | null;
};
