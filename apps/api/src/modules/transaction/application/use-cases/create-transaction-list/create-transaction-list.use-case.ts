import { Injectable } from '@nestjs/common';

import { AccountCurrencyPort } from '../../../domain/account-currency.port';
import { TransactionListIdTakenError } from '../../../domain/transaction-list.errors';
import type { TransactionList } from '../../../domain/transaction-list/transaction-list';
import type { TransactionListOverview } from '../../../domain/transaction-list/transaction-list-activity';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import type { CreateTransactionListInput } from './create-transaction-list.input';
import type { CreateTransactionListOutput } from './create-transaction-list.output';

function emptyOverviewOf(list: TransactionList): TransactionListOverview {
  return { ...list, role: 'owner', memberCount: 1, count: 0, expenseTotal: 0, incomeTotal: 0 };
}

@Injectable()
export class CreateTransactionListUseCase {
  constructor(
    private readonly transactionListRepository: TransactionListRepository,
    private readonly accountCurrency: AccountCurrencyPort,
  ) {}

  async execute(input: CreateTransactionListInput): Promise<CreateTransactionListOutput> {
    const existing = await this.transactionListRepository.findById(input.id);
    if (existing) {
      if (existing.ownerId !== input.userId) {
        throw new TransactionListIdTakenError(input.id);
      }
      return { list: await this.currentOverviewOf(existing, input.userId), created: false };
    }

    const created = await this.transactionListRepository.create({
      id: input.id,
      ownerId: input.userId,
      name: input.name,
      icon: input.icon,
      color: input.color,
      description: input.description,
      currency: await this.accountCurrency.currencyOf(input.userId),
    });
    if (created !== 'id_taken') {
      return { list: emptyOverviewOf(created), created: true };
    }

    return this.recoverFromLostIdRace(input.id, input.userId);
  }

  private async recoverFromLostIdRace(id: string, userId: string): Promise<CreateTransactionListOutput> {
    const retried = await this.transactionListRepository.findOwned(id, userId);
    if (!retried) {
      throw new TransactionListIdTakenError(id);
    }
    return { list: await this.currentOverviewOf(retried, userId), created: false };
  }

  private async currentOverviewOf(list: TransactionList, userId: string): Promise<TransactionListOverview> {
    const overviews = await this.transactionListRepository.findOverviews(userId);
    return overviews.find((overview) => overview.id === list.id) ?? emptyOverviewOf(list);
  }
}
