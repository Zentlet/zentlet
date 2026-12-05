import type { RecurringTransaction } from '../../../domain/recurring-transaction/recurring-transaction';

export type StartRecurringSeriesOutput = {
  recurringTransaction: RecurringTransaction;
  transactionId: string;
};
