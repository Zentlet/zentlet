import type { Transaction } from './transaction';

export type RecurrenceFrequency = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL' | 'ANNUAL';

export abstract class RecurringSeriesPort {
  abstract start(firstOccurrence: Transaction, frequency: RecurrenceFrequency): Promise<Transaction>;
}
