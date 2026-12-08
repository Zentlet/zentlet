import { Injectable } from '@nestjs/common';

import { fail } from '../../../domain/inbox.errors';
import { InboxLedger } from '../../../domain/inbox-ledger';
import type { AcceptedInboxTransactionDraft } from '../../../domain/inbox-transaction/inbox-transaction';
import { InboxTransactionRepository } from '../../../domain/inbox-transaction/inbox-transaction.repository';
import { InboxSenderRepository } from '../../../domain/inbox-sender/inbox-sender.repository';
import { MerchantRuleRepository } from '../../../domain/merchant-rule/merchant-rule.repository';
import { merchantKey } from '../../parsing/merchant-key';
import type { AcceptInboxTransactionInput } from './accept-inbox-transaction.input';
import type { AcceptInboxTransactionOutput } from './accept-inbox-transaction.output';

@Injectable()
export class AcceptInboxTransactionUseCase {
  constructor(
    private readonly inboxTransactionRepository: InboxTransactionRepository,
    private readonly inboxSenderRepository: InboxSenderRepository,
    private readonly merchantRuleRepository: MerchantRuleRepository,
    private readonly inboxLedger: InboxLedger,
  ) {}

  async execute(userId: string, id: string, input: AcceptInboxTransactionInput) {
    const item = await this.inboxTransactionRepository.findPendingOwned(userId, id);
    if (!item) {
      return fail('not_found');
    }

    const ownsCategory = await this.inboxTransactionRepository.categoryBelongsTo(userId, input.categoryId);
    if (!ownsCategory) {
      return fail('category_not_found');
    }

    const draft: AcceptedInboxTransactionDraft = {
      userId,
      description: input.description,
      amount: input.amount,
      type: input.type,
      categoryId: input.categoryId,
      transactionDate: new Date(input.transactionDate),
      reference: item.reference,
    };

    const transactionIdReusedByRetries = item.id;
    const transaction = await this.inboxLedger.record(transactionIdReusedByRetries, draft);

    const accepted = await this.inboxTransactionRepository.markAccepted(item.id, {
      categoryId: input.categoryId,
      transactionId: transaction.id,
    });
    if (!accepted) {
      return fail('not_found');
    }

    const key = merchantKey(item.merchant ?? item.description);
    if (key) {
      await this.merchantRuleRepository.upsert(userId, key, input.categoryId, input.description);
    }
    await this.inboxSenderRepository.recordAcceptance(userId, item.senderAddress);

    return { transaction } satisfies AcceptInboxTransactionOutput;
  }
}
