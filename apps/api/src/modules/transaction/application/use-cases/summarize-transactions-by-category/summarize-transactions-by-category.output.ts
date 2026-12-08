import type { TransactionSummary } from '../../../domain/transaction/transaction';

export type SummarizeTransactionsByCategoryOutput = TransactionSummary & {
  presentIds: string[];
};
