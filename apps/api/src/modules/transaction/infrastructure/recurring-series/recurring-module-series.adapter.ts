import { Injectable } from '@nestjs/common';

import { StartRecurringSeriesUseCase } from '../../../recurring/application/use-cases/start-recurring-series/start-recurring-series.use-case';
import type { Transaction } from '../../domain/transaction/transaction';
import { type RecurrenceFrequency, RecurringSeriesPort } from '../../domain/transaction/recurring-series.port';

@Injectable()
export class RecurringModuleSeriesAdapter extends RecurringSeriesPort {
  constructor(private readonly startRecurringSeries: StartRecurringSeriesUseCase) {
    super();
  }

  async start(firstOccurrence: Transaction, frequency: RecurrenceFrequency): Promise<Transaction> {
    const { recurringTransaction } = await this.startRecurringSeries.execute({
      userId: firstOccurrence.userId,
      type: firstOccurrence.type,
      amount: firstOccurrence.amount,
      description: firstOccurrence.description,
      categoryId: firstOccurrence.categoryId,
      frequency,
      anchorDate: firstOccurrence.transactionDate,
      listId: firstOccurrence.listId,
      firstTransactionId: firstOccurrence.id,
      reference: firstOccurrence.reference,
    });

    return {
      ...firstOccurrence,
      transactionDate: recurringTransaction.anchorDate,
      recurringTransactionId: recurringTransaction.id,
      createdAt: recurringTransaction.createdAt,
      updatedAt: recurringTransaction.updatedAt,
    };
  }
}
