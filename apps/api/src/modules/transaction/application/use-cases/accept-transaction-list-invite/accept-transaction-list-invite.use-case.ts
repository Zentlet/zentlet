import { Injectable } from '@nestjs/common';

import { AccountCurrencyPort } from '../../../domain/account-currency.port';
import { TransactionListCurrencyMismatchError, TransactionListInviteInvalidError } from '../../../domain/transaction-list.errors';
import type { TransactionList } from '../../../domain/transaction-list/transaction-list';
import { TransactionListNotifier } from '../../../domain/transaction-list/transaction-list-notifier';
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
    private readonly transactionListNotifier: TransactionListNotifier,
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
    const list = await this.transactionListRepository.findById(invite.listId);
    if (invite.role === 'editor' && list) {
      await this.ensureSameCurrencyAsAccount(list, input.userId);
    }

    const accepted = await this.transactionListInviteRepository.accept(invite.id, input.userId, now);
    if (accepted === 'not_usable') {
      throw new TransactionListInviteInvalidError();
    }

    if (list) {
      await this.notifyOwner(list, input.userId);
    }
    return { listId: invite.listId, joined: true };
  }

  private async ensureSameCurrencyAsAccount(list: TransactionList, userId: string): Promise<void> {
    if (list.currency !== (await this.accountCurrency.currencyOf(userId))) {
      throw new TransactionListCurrencyMismatchError(list.id);
    }
  }

  private async notifyOwner(list: TransactionList, memberId: string): Promise<void> {
    const memberName = await this.transactionListMemberRepository.findName(memberId);
    await this.transactionListNotifier.memberJoined(list.ownerId, { listId: list.id, listName: list.name, memberName });
  }
}
