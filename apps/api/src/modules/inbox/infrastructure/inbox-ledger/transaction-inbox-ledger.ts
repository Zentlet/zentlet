import { Injectable } from '@nestjs/common';

import { CreateTransactionUseCase } from '../../../transaction/index';
import { InboxLedger, type RecordedTransaction } from '../../domain/inbox-ledger';
import type { AcceptedInboxTransactionDraft } from '../../domain/inbox-transaction/inbox-transaction';

@Injectable()
export class TransactionInboxLedger extends InboxLedger {
  constructor(private readonly createTransaction: CreateTransactionUseCase) {
    super();
  }

  async record(transactionId: string, draft: AcceptedInboxTransactionDraft): Promise<RecordedTransaction> {
    const { transaction } = await this.createTransaction.execute({
      id: transactionId,
      userId: draft.userId,
      type: draft.type,
      amount: draft.amount,
      categoryId: draft.categoryId,
      description: draft.description,
      reference: draft.reference,
      transactionDate: draft.transactionDate,
    });

    return {
      id: transaction.id,
      description: transaction.description,
      amount: transaction.amount,
      type: transaction.type,
      categoryId: transaction.categoryId,
      transactionDate: transaction.transactionDate,
      reference: transaction.reference,
      recurringTransactionId: transaction.recurringTransactionId,
      listId: transaction.listId,
    };
  }
}
