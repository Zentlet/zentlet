import type { Transaction } from '../../../domain/transaction/transaction';

export type CreateTransactionOutput = {
  transaction: Transaction;
  created: boolean;
};
