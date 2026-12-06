import { Injectable } from '@nestjs/common';

import { TransactionListIdTakenError } from '../../../domain/transaction-list.errors';
import { TransactionListRepository } from '../../../domain/transaction-list/transaction-list.repository';
import type { CreateTransactionListInput } from './create-transaction-list.input';
import type { CreateTransactionListOutput } from './create-transaction-list.output';

@Injectable()
export class CreateTransactionListUseCase {
  constructor(private readonly transactionListRepository: TransactionListRepository) {}

  async execute(input: CreateTransactionListInput): Promise<CreateTransactionListOutput> {
    const existing = await this.transactionListRepository.findById(input.id);
    if (existing) {
      if (existing.ownerId !== input.userId) {
        throw new TransactionListIdTakenError(input.id);
      }
      return { list: existing, created: false };
    }

    const created = await this.transactionListRepository.create({
      id: input.id,
      ownerId: input.userId,
      name: input.name,
      icon: input.icon,
      color: input.color,
      currency: input.currency,
    });
    if (created !== 'id_taken') {
      return { list: created, created: true };
    }

    return this.recoverFromLostIdRace(input.id, input.userId);
  }

  private async recoverFromLostIdRace(id: string, userId: string): Promise<CreateTransactionListOutput> {
    const retried = await this.transactionListRepository.findOwned(id, userId);
    if (!retried) {
      throw new TransactionListIdTakenError(id);
    }
    return { list: retried, created: false };
  }
}
