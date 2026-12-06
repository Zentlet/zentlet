import { Injectable } from '@nestjs/common';

import { TransactionListInviteInvalidError } from '../../../domain/transaction-list.errors';
import { hashInviteToken } from '../../../domain/transaction-list-invite/invite-token';
import { isInviteUsable } from '../../../domain/transaction-list-invite/transaction-list-invite.policy';
import { TransactionListInviteRepository } from '../../../domain/transaction-list-invite/transaction-list-invite.repository';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { AcceptTransactionListInviteInput } from './accept-transaction-list-invite.input';
import type { AcceptTransactionListInviteOutput } from './accept-transaction-list-invite.output';

@Injectable()
export class AcceptTransactionListInviteUseCase {
  constructor(
    private readonly transactionListInviteRepository: TransactionListInviteRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
  ) {}

  async execute(input: AcceptTransactionListInviteInput, now = new Date()): Promise<AcceptTransactionListInviteOutput> {
    const invite = await this.transactionListInviteRepository.findByTokenHash(hashInviteToken(input.token));
    if (!invite) {
      throw new TransactionListInviteInvalidError();
    }

    const existingMembership = await this.transactionListMemberRepository.find(invite.listId, input.userId);
    if (existingMembership) {
      return { listId: invite.listId, joined: false };
    }

    if (!isInviteUsable(invite, now)) {
      throw new TransactionListInviteInvalidError();
    }

    const accepted = await this.transactionListInviteRepository.accept(invite.id, input.userId, now);
    if (accepted === 'not_usable') {
      throw new TransactionListInviteInvalidError();
    }

    return { listId: invite.listId, joined: true };
  }
}
