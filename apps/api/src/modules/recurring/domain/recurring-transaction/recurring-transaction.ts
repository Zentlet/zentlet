export type RecurringTransactionType = 'expense' | 'income';

export type RecurrenceFrequency = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL' | 'ANNUAL';

export type RecurringTransaction = {
  id: string;
  userId: string;
  type: RecurringTransactionType;
  amount: number;
  description: string | null;
  categoryId: string;
  frequency: RecurrenceFrequency;
  anchorDate: Date;
  nextDueDate: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type OccurrenceDraft = {
  userId: string;
  type: RecurringTransactionType;
  amount: number;
  description: string | null;
  categoryId: string;
  transactionDate: Date;
  recurringTransactionId: string;
  listId: string;
};

export type StartSeriesDraft = {
  id: string;
  userId: string;
  type: RecurringTransactionType;
  amount: number;
  description: string | null;
  categoryId: string;
  frequency: RecurrenceFrequency;
  anchorDate: Date;
  nextDueDate: Date;
  createdAt: Date;
  updatedAt: Date;
  firstTransaction: {
    id: string;
    listId: string;
    reference: string | null;
  };
};

export type StartSeriesResult = {
  recurringTransaction: RecurringTransaction;
  transactionId: string;
};
