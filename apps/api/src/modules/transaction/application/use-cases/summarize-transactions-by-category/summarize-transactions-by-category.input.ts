export type SummarizeTransactionsByCategoryInput = {
  userId: string;
  listId?: string;
  from?: Date;
  before?: Date;
  transactionIdsToCheck: string[];
};
