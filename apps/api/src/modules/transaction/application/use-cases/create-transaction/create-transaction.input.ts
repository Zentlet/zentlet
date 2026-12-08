import type { RecurrenceFrequency } from '../../../domain/transaction/recurring-series.port';
import type { TransactionType } from '../../../domain/transaction/transaction';

export type CreateTransactionInput = {
  id?: string;
  userId: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  description?: string | null;
  reference?: string | null;
  transactionDate: Date;
  listId?: string;
  recurrence?: RecurrenceFrequency;
};
