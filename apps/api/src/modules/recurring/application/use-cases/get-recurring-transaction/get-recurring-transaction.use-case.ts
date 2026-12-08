import { Injectable } from '@nestjs/common';

import type { RecurringTransaction } from '../../../domain/recurring-transaction/recurring-transaction';
import { RecurringTransactionRepository } from '../../../domain/recurring-transaction/recurring-transaction.repository';
import { RecurringTransactionNotFoundError } from '../../../domain/recurring.errors';
import type { GetRecurringTransactionInput } from './get-recurring-transaction.input';

@Injectable()
export class GetRecurringTransactionUseCase {
  constructor(private readonly recurringTransactionRepository: RecurringTransactionRepository) {}

  async execute(input: GetRecurringTransactionInput): Promise<RecurringTransaction> {
    const recurringTransaction = await this.recurringTransactionRepository.findOwned(input.id, input.userId);
    if (!recurringTransaction) {
      throw new RecurringTransactionNotFoundError(input.id);
    }
    return recurringTransaction;
  }
}
