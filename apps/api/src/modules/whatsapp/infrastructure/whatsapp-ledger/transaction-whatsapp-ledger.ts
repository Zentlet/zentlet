import { Injectable } from '@nestjs/common';

import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { ListCategoriesUseCase } from '../../../category/index';
import { DeleteTransactionUseCase } from '../../../transaction/application/use-cases/delete-transaction/delete-transaction.use-case';
import { TransactionNotFoundError } from '../../../transaction/domain/transaction/transaction.errors';
import { CreateTransactionUseCase } from '../../../transaction/index';
import { WhatsappLedger, type RecordableMovement, type WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';

@Injectable()
export class TransactionWhatsappLedger extends WhatsappLedger {
  constructor(
    private readonly listCategories: ListCategoriesUseCase,
    private readonly createTransaction: CreateTransactionUseCase,
    private readonly logger: Logger,
    private readonly deleteTransaction: DeleteTransactionUseCase,
  ) {
    super();
  }

  async categories(userId: string): Promise<WhatsappCategory[]> {
    const categories = await this.listCategories.execute({ userId });
    return categories.map((category) => ({ id: category.id, name: category.name }));
  }

  // Never throws: the port's contract is that a failed record leaves the
  // draft pending rather than crashing the conversation handler.
  async record(userId: string, movementId: string, movement: RecordableMovement): Promise<boolean> {
    try {
      await this.createTransaction.execute({
        id: movementId,
        userId,
        type: movement.type,
        amount: movement.amount,
        categoryId: movement.categoryId,
        description: movement.description,
        transactionDate: new Date(),
      });
      return true;
    } catch (error) {
      this.logger.error({ err: error, userId, movementId }, 'whatsapp.record_failed');
      return false;
    }
  }

  async remove(userId: string, movementIds: string[]): Promise<number> {
    let removedCount = 0;
    for (const movementId of movementIds) {
      if (await this.removeOne(userId, movementId)) {
        removedCount += 1;
      }
    }
    return removedCount;
  }

  private async removeOne(userId: string, movementId: string): Promise<boolean> {
    try {
      await this.deleteTransaction.execute({ id: movementId, userId });
      return true;
    } catch (error) {
      if (!(error instanceof TransactionNotFoundError)) {
        this.logger.error({ err: error, userId, movementId }, 'whatsapp.remove_failed');
      }
      return false;
    }
  }
}
