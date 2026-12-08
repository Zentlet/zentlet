import type { Transaction } from '../../domain/transaction/transaction';
import { type RecurrenceFrequency, RecurringSeriesPort } from '../../domain/transaction/recurring-series.port';
import type { InMemoryTransactionRepository } from '../transaction/in-memory-transaction.repository';

type StartedSeries = { firstTransactionId: string; frequency: RecurrenceFrequency };

export class InMemoryRecurringSeriesAdapter extends RecurringSeriesPort {
  readonly startedSeries: StartedSeries[] = [];

  constructor(private readonly transactionRepository: InMemoryTransactionRepository) {
    super();
  }

  async start(firstOccurrence: Transaction, frequency: RecurrenceFrequency): Promise<Transaction> {
    const created = await this.transactionRepository.create({ ...firstOccurrence, recurringTransactionId: crypto.randomUUID() });
    if (created === 'id_taken') {
      throw new Error(`Transaction id ${firstOccurrence.id} is already taken`);
    }
    this.startedSeries.push({ firstTransactionId: firstOccurrence.id, frequency });
    return created;
  }
}
