import type { RecordedTransaction } from '../../../domain/inbox-ledger';

export type AcceptInboxTransactionOutput = {
  transaction: RecordedTransaction;
};
