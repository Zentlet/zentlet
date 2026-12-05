import { Injectable } from '@nestjs/common';

import { CategoryOwnershipPort } from '../../../domain/category-ownership.port';
import type { Transaction } from '../../../domain/transaction/transaction';
import { TransactionRepository } from '../../../domain/transaction/transaction.repository';
import { CategoryNotOwnedError, InvalidTransactionAmountError, TransactionIdTakenError } from '../../../domain/transaction.errors';
import { ListPlacementService } from '../../services/list-placement.service';
import type { CreateTransactionInput } from './create-transaction.input';
import type { CreateTransactionOutput } from './create-transaction.output';

@Injectable()
export class CreateTransactionUseCase {
  constructor(
    private readonly transactionRepository: TransactionRepository,
    private readonly listPlacement: ListPlacementService,
    private readonly categoryOwnership: CategoryOwnershipPort,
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

    const listId = await this.listPlacement.resolveTargetListId(input.userId, input.listId ?? null);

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

    const created = await this.transactionRepository.create(draft);
    if (created !== 'id_taken') {
      return { transaction: created, created: true };
    }

    return this.recoverFromLostIdRace(draft.id, input.userId);
  }

  private async recoverFromLostIdRace(id: string, userId: string): Promise<CreateTransactionOutput> {
    const retried = await this.transactionRepository.findOwned(id, userId);
    if (!retried) {
      throw new TransactionIdTakenError(id);
    }
    return { transaction: retried, created: false };
  }
}
