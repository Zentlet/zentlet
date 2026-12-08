import type { RecurrenceFrequency, RecurringTransaction } from '../../domain/recurring-transaction/recurring-transaction';

const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;

export type RecurringTransactionResponse = {
  id: string;
  frequency: RecurrenceFrequency;
  nextDueDate: string;
};

export function toRecurringTransactionResponse(recurringTransaction: RecurringTransaction): RecurringTransactionResponse {
  return {
    id: recurringTransaction.id,
    frequency: recurringTransaction.frequency,
    nextDueDate: recurringTransaction.nextDueDate.toISOString().slice(0, ISO_DATE_LENGTH),
  };
}
