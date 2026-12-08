import { InboxLedger, type RecordedTransaction } from '../../domain/inbox-ledger';
import type { AcceptedInboxTransactionDraft } from '../../domain/inbox-transaction/inbox-transaction';

type StoredTransaction = RecordedTransaction & { userId: string };

export class InMemoryInboxLedger extends InboxLedger {
  private readonly transactions = new Map<string, StoredTransaction>();

  async record(transactionId: string, draft: AcceptedInboxTransactionDraft): Promise<RecordedTransaction> {
    const existing = this.transactions.get(transactionId);
    if (existing) {
      if (existing.userId !== draft.userId) {
        throw new Error(`Transaction id "${transactionId}" already belongs to another user`);
      }
      return withoutOwner(existing);
    }

    const stored: StoredTransaction = {
      id: transactionId,
      userId: draft.userId,
      description: draft.description,
      amount: draft.amount,
      type: draft.type,
      categoryId: draft.categoryId,
      transactionDate: draft.transactionDate,
      reference: draft.reference,
      recurringTransactionId: null,
      listId: `private-list-${draft.userId}`,
    };
    this.transactions.set(transactionId, stored);
    return withoutOwner(stored);
  }

  recordedFor(userId: string): RecordedTransaction[] {
    return [...this.transactions.values()].filter((transaction) => transaction.userId === userId).map(withoutOwner);
  }
}

function withoutOwner({ userId: _userId, ...transaction }: StoredTransaction): RecordedTransaction {
  return transaction;
}
