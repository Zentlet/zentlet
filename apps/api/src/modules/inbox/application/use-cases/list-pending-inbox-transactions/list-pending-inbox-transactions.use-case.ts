import { Injectable } from '@nestjs/common';

import type { InboxTransaction } from '../../../domain/inbox-transaction/inbox-transaction';
import { InboxTransactionRepository } from '../../../domain/inbox-transaction/inbox-transaction.repository';

@Injectable()
export class ListPendingInboxTransactionsUseCase {
  constructor(private readonly inboxTransactionRepository: InboxTransactionRepository) {}

  execute(userId: string): Promise<InboxTransaction[]> {
    return this.inboxTransactionRepository.findPending(userId);
  }
}
