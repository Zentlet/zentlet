import { Injectable } from '@nestjs/common';

import { AccountCurrencyPort } from '../../../domain/account-currency.port';
import {
  TransactionListCurrencyMismatchError,
  TransactionListForbiddenError,
  TransactionListNotFoundError,
  TransactionListTransactionNotFoundError,
} from '../../../domain/transaction-list.errors';
import { canContribute } from '../../../domain/transaction-list/transaction-list-role.policy';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import { TransactionListMemberRepository } from '../../../domain/transaction-list-member/transaction-list-member.repository';
import type { AssignTransactionListEntriesInput } from './assign-transaction-list-entries.input';

@Injectable()
export class AssignTransactionListEntriesUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
    private readonly transactionListMemberRepository: TransactionListMemberRepository,
    private readonly accountCurrency: AccountCurrencyPort,
  ) {}

  async execute(input: AssignTransactionListEntriesInput): Promise<number> {
    const membership = await this.transactionListMemberRepository.find(input.listId, input.userId);
    if (!membership) {
      throw new TransactionListNotFoundError(input.listId);
    }

    const list = await this.transactionListRepository.findById(input.listId);
    if (!list) {
      throw new TransactionListNotFoundError(input.listId);
    }
    if (!canContribute(membership.role)) {
      throw new TransactionListForbiddenError(input.listId);
    }

    const isSharedList = list.privateOwnerId === null;
    if (isSharedList && list.currency !== (await this.accountCurrency.currencyOf(input.userId))) {
      throw new TransactionListCurrencyMismatchError(input.listId);
    }

    const uniqueTransactionIds = [...new Set(input.transactionIds)];
    const ownedCount = await this.transactionListRepository.countOwnedTransactions(input.userId, uniqueTransactionIds);
    if (ownedCount !== uniqueTransactionIds.length) {
      throw new TransactionListTransactionNotFoundError(input.listId);
    }

    const assigned = await this.transactionListRepository.assignAsContributor(input.listId, input.userId, uniqueTransactionIds);
    if (assigned === 'not_contributor') {
      throw new TransactionListForbiddenError(input.listId);
    }
    return assigned;
  }
}
