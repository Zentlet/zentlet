import type { TransactionPatch } from '../../../domain/transaction/transaction';

export type UpdateTransactionInput = {
  id: string;
  userId: string;
  patch: TransactionPatch;
};
