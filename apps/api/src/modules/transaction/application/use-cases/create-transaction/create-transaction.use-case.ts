import { Injectable } from '@nestjs/common';

import { CategoryOwnershipPort } from '../../../domain/category-ownership.port';
import { canUseRequestedList } from '../../../domain/transaction-list/transaction-list-placement.policy';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import { BudgetMonitorPort } from '../../../domain/transaction/budget-monitor.port';
import { type RecurrenceFrequency, RecurringSeriesPort } from '../../../domain/transaction/recurring-series.port';
import type { Transaction } from '../../../domain/transaction/transaction';
import { TransactionRepository } from '../../../domain/transaction/transaction.repository';
import { CategoryNotOwnedError, InvalidTransactionAmountError, TransactionIdTakenError } from '../../../domain/transaction/transaction.errors';
import type { CreateTransactionInput } from './create-transaction.input';
import type { CreateTransactionOutput } from './create-transaction.output';

function requestedListId(input: CreateTransactionInput): string | null {
  const isRecurringSeries = Boolean(input.recurrence);
  if (isRecurringSeries) {
    return null;
  }
  return input.listId ?? null;
}

@Injectable()
export class CreateTransactionUseCase {
  constructor(
    private readonly transactionRepository: TransactionRepository,
    private readonly transactionListRepository: TransactionListRepository,
    private readonly categoryOwnership: CategoryOwnershipPort,
    private readonly recurringSeries: RecurringSeriesPort,
    private readonly budgetMonitor: BudgetMonitorPort,
  ) {}

  async execute(input: CreateTransactionInput): Promise<CreateTransactionOutput> {
    if (input.id) {
      const existing = await this.transactionRepository.findById(input.id);
      if (existing) {
        if (existing.userId !== input.userId) {
          throw new TransactionIdTakenError(input.id);
        }
        return { transaction: existing, created: false };
      }
    }

    if (!(input.amount > 0)) {
      throw new InvalidTransactionAmountError(input.amount);
    }

    const ownsCategory = await this.categoryOwnership.belongsToUser(input.categoryId, input.userId);
    if (!ownsCategory) {
      throw new CategoryNotOwnedError(input.categoryId);
    }

    const listId = await this.resolveTargetListId(input.userId, requestedListId(input));

    const now = new Date();
    const draft: Transaction = {
      id: input.id ?? crypto.randomUUID(),
      userId: input.userId,
      type: input.type,
      amount: input.amount,
      categoryId: input.categoryId,
      description: input.description ?? null,
      reference: input.reference ?? null,
      transactionDate: input.transactionDate,
      recurringTransactionId: null,
      listId,
      createdAt: now,
      updatedAt: now,
    };

    const created = await this.save(draft, input.recurrence);
    if (created !== 'id_taken') {
      if (created.type === 'expense') {
        this.budgetMonitor.scheduleCheck(input.userId, created.categoryId);
      }
      return { transaction: created, created: true };
    }

    return this.recoverFromLostIdRace(draft.id, input.userId);
  }

  private save(draft: Transaction, recurrence: RecurrenceFrequency | undefined): Promise<Transaction | 'id_taken'> {
    if (recurrence) {
      return this.recurringSeries.start(draft, recurrence);
    }
    return this.transactionRepository.create(draft);
  }

  private async recoverFromLostIdRace(id: string, userId: string): Promise<CreateTransactionOutput> {
    const retried = await this.transactionRepository.findOwned(id, userId);
    if (!retried) {
      throw new TransactionIdTakenError(id);
    }
    return { transaction: retried, created: false };
  }

  private async resolveTargetListId(userId: string, requestedListId: string | null): Promise<string> {
    const privateList = await this.transactionListRepository.ensurePrivateList(userId);
    if (!requestedListId) {
      return privateList.id;
    }

    const membership = await this.transactionListRepository.findMembership(requestedListId, userId);
    if (canUseRequestedList(membership, privateList, userId)) {
      return requestedListId;
    }

    return privateList.id;
  }
}
