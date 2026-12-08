import type {
  OccurrenceDraft,
  RecurringTransaction,
  StartSeriesDraft,
  StartSeriesResult,
} from './recurring-transaction';

export abstract class RecurringTransactionRepository {
  abstract startSeries(draft: StartSeriesDraft): Promise<StartSeriesResult>;

  abstract findOwned(id: string, userId: string): Promise<RecurringTransaction | null>;

  abstract findDueBy(date: Date): Promise<RecurringTransaction[]>;

  abstract recordOccurrences(id: string, occurrences: OccurrenceDraft[], previousNextDueDate: Date, nextDueDate: Date): Promise<number>;

  abstract deleteOwned(id: string, userId: string): Promise<boolean>;
}
