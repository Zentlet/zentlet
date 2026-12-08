import { Injectable } from '@nestjs/common';

import { TransactionListInviteInvalidError } from '../../../domain/transaction-list.errors';
import { hashInviteToken } from '../../../domain/transaction-list-invite/invite-token';
import { isInviteUsable } from '../../../domain/transaction-list-invite/transaction-list-invite.policy';
import { TransactionListInviteRepository } from '../../../domain/transaction-list-invite/transaction-list-invite.repository';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { PreviewTransactionListInviteInput } from './preview-transaction-list-invite.input';
import type { PreviewTransactionListInviteOutput } from './preview-transaction-list-invite.output';

@Injectable()
export class PreviewTransactionListInviteUseCase {
  constructor(
    private readonly transactionListInviteRepository: TransactionListInviteRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
  ) {}

  async execute(input: PreviewTransactionListInviteInput, now = new Date()): Promise<PreviewTransactionListInviteOutput> {
    const invite = await this.transactionListInviteRepository.findPreviewByTokenHash(hashInviteToken(input.token));
    if (!invite) {
      throw new TransactionListInviteInvalidError();
    }

    const isMember = (await this.transactionListMemberRepository.find(invite.listId, input.userId)) !== null;
    if (!isMember && !isInviteUsable(invite, now)) {
      throw new TransactionListInviteInvalidError();
    }

    return { invite, isMember };
  }
}
