export type TransactionType = 'expense' | 'income';

export type Transaction = {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  description: string | null;
  reference: string | null;
  transactionDate: Date;
  recurringTransactionId: string | null;
  listId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type TransactionPatch = Partial<
  Pick<Transaction, 'type' | 'description' | 'reference' | 'amount' | 'categoryId' | 'transactionDate'>
>;

export type TransactionFilters = {
  userId: string;
  type?: TransactionType;
  categoryId?: string;
  listId?: string;
  from?: Date;
  to?: Date;
};

export type TransactionFeedFilters = {
  userId: string;
  type?: TransactionType;
  categoryId?: string;
  listId?: string;
  from?: Date;
  before?: Date;
  search?: string;
};

export type TransactionSummaryFilters = {
  userId: string;
  listId?: string;
  from?: Date;
  before?: Date;
};

export type TransactionTypeTotals = {
  expense: number;
  income: number;
};

export type TransactionSummary = {
  count: number;
  expenseTotal: number;
  incomeTotal: number;
  byCategory: Record<string, TransactionTypeTotals>;
};

export type FeedCursor = {
  transactionDate: Date;
  createdAt: Date;
  id: string;
};
