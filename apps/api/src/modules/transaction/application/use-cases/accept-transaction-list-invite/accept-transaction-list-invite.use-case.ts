import { Injectable } from '@nestjs/common';

import { AccountCurrencyPort } from '../../../domain/account-currency.port';
import { TransactionListCurrencyMismatchError, TransactionListInviteInvalidError } from '../../../domain/transaction-list.errors';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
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
    private readonly transactionListRepository: TransactionListRepository,
    private readonly accountCurrency: AccountCurrencyPort,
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
    if (invite.role === 'editor') {
      await this.ensureSameCurrencyAsAccount(invite.listId, input.userId);
    }

    const accepted = await this.transactionListInviteRepository.accept(invite.id, input.userId, now);
    if (accepted === 'not_usable') {
      throw new TransactionListInviteInvalidError();
    }

    return { listId: invite.listId, joined: true };
  }

  private async ensureSameCurrencyAsAccount(listId: string, userId: string): Promise<void> {
    const list = await this.transactionListRepository.findById(listId);
    if (list && list.currency !== (await this.accountCurrency.currencyOf(userId))) {
      throw new TransactionListCurrencyMismatchError(listId);
    }
  }
}
