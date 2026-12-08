import { Injectable } from '@nestjs/common';

import { CategoryOwnershipPort } from '../../../domain/category-ownership.port';
import { BudgetMonitorPort } from '../../../domain/transaction/budget-monitor.port';
import { TransactionRepository } from '../../../domain/transaction/transaction.repository';
import { CategoryNotOwnedError, InvalidTransactionAmountError, TransactionNotFoundError } from '../../../domain/transaction/transaction.errors';
import type { UpdateTransactionInput } from './update-transaction.input';
import type { UpdateTransactionOutput } from './update-transaction.output';

@Injectable()
export class UpdateTransactionUseCase {
  constructor(
    private readonly transactionRepository: TransactionRepository,
    private readonly categoryOwnership: CategoryOwnershipPort,
    private readonly budgetMonitor: BudgetMonitorPort,
  ) {}

  async execute(input: UpdateTransactionInput): Promise<UpdateTransactionOutput> {
    if (input.patch.amount !== undefined && !(input.patch.amount > 0)) {
      throw new InvalidTransactionAmountError(input.patch.amount);
    }

    if (input.patch.categoryId !== undefined) {
      const ownsCategory = await this.categoryOwnership.belongsToUser(input.patch.categoryId, input.userId);
      if (!ownsCategory) {
        throw new CategoryNotOwnedError(input.patch.categoryId);
      }
    }

    const updated = await this.transactionRepository.update(input.id, input.userId, input.patch);
    if (!updated) {
      throw new TransactionNotFoundError(input.id);
    }

    if (updated.type === 'expense') {
      this.budgetMonitor.scheduleCheck(input.userId, updated.categoryId);
    }
    return { transaction: updated };
  }
}
