import type { AcceptedInboxTransactionDraft, TransactionType } from './inbox-transaction/inbox-transaction';

export type RecordedTransaction = {
  id: string;
  description: string | null;
  amount: number;
  type: TransactionType;
  categoryId: string;
  transactionDate: Date;
  reference: string | null;
  recurringTransactionId: string | null;
  listId: string;
};

export abstract class InboxLedger {
  abstract record(transactionId: string, draft: AcceptedInboxTransactionDraft): Promise<RecordedTransaction>;
}
