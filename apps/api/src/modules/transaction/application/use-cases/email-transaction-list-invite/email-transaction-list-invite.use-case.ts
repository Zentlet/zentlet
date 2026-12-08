import { Injectable } from '@nestjs/common';

import { TransactionListInviteEmailFailedError } from '../../../domain/transaction-list.errors';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import type { TransactionListInvite } from '../../../domain/transaction-list-invite/transaction-list-invite';
import { TransactionListInviteMailer } from '../../../domain/transaction-list-invite/transaction-list-invite-mailer';
import { TransactionListInviteRepository } from '../../../domain/transaction-list-invite/transaction-list-invite.repository';
import { InviteToTransactionListUseCase } from '../invite-to-transaction-list/invite-to-transaction-list.use-case';
import type { EmailTransactionListInviteInput } from './email-transaction-list-invite.input';

@Injectable()
export class EmailTransactionListInviteUseCase {
  constructor(
    private readonly inviteToTransactionList: InviteToTransactionListUseCase,
    private readonly transactionListInviteRepository: TransactionListInviteRepository,
    private readonly transactionListRepository: TransactionListRepository,
    private readonly transactionListInviteMailer: TransactionListInviteMailer,
  ) {}

  async execute(input: EmailTransactionListInviteInput): Promise<TransactionListInvite> {
    const { invite, token } = await this.inviteToTransactionList.execute({
      userId: input.userId,
      listId: input.listId,
      role: input.role,
      email: input.email,
    });

    const list = await this.transactionListRepository.findById(input.listId);
    const sent = await this.transactionListInviteMailer.send({
      to: input.email,
      token,
      inviterName: input.inviterName,
      listName: list?.name ?? '',
      locale: input.locale,
    });
    if (!sent) {
      await this.transactionListInviteRepository.revoke(input.listId, invite.id, new Date());
      throw new TransactionListInviteEmailFailedError(input.listId);
    }

    return invite;
  }
}
