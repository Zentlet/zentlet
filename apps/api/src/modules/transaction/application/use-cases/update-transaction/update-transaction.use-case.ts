import { Injectable } from '@nestjs/common';

import { CategoryOwnershipPort } from '../../../domain/category-ownership.port';
import { TransactionRepository } from '../../../domain/transaction/transaction.repository';
import { CategoryNotOwnedError, InvalidTransactionAmountError, TransactionNotFoundError } from '../../../domain/transaction/transaction.errors';
import type { UpdateTransactionInput } from './update-transaction.input';
import type { UpdateTransactionOutput } from './update-transaction.output';

@Injectable()
export class UpdateTransactionUseCase {
  constructor(
    private readonly transactionRepository: TransactionRepository,
    private readonly categoryOwnership: CategoryOwnershipPort,
  ) {}

  async execute(input: UpdateTransactionInput): Promise<UpdateTransactionOutput> {
    const existing = await this.transactionRepository.findOwned(input.id, input.userId);
    if (!existing) {
      throw new TransactionNotFoundError(input.id);
    }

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

    return { transaction: updated };
  }
}
