import { Injectable } from '@nestjs/common';

import type {
  OccurrenceDraft,
  RecurringTransaction,
  StartSeriesDraft,
  StartSeriesResult,
} from '../../domain/recurring-transaction/recurring-transaction';
import { RecurringTransactionRepository } from '../../domain/recurring-transaction/recurring-transaction.repository';

type StoredOccurrence = { id: string; transactionDate: Date; listId: string };

@Injectable()
export class InMemoryRecurringTransactionRepository extends RecurringTransactionRepository {
  private readonly templates = new Map<string, RecurringTransaction>();
  private readonly occurrencesKeptAfterStop = new Map<string, StoredOccurrence[]>();

  async startSeries(draft: StartSeriesDraft): Promise<StartSeriesResult> {
    const recurringTransaction: RecurringTransaction = {
      id: draft.id,
      userId: draft.userId,
      type: draft.type,
      amount: draft.amount,
      description: draft.description,
      categoryId: draft.categoryId,
      frequency: draft.frequency,
      anchorDate: draft.anchorDate,
      nextDueDate: draft.nextDueDate,
      createdAt: draft.createdAt,
      updatedAt: draft.updatedAt,
    };

    this.templates.set(draft.id, recurringTransaction);
    this.occurrencesKeptAfterStop.set(draft.id, [
      { id: draft.firstTransaction.id, transactionDate: draft.anchorDate, listId: draft.firstTransaction.listId },
    ]);

    return { recurringTransaction, transactionId: draft.firstTransaction.id };
  }

  async findOwned(id: string, userId: string): Promise<RecurringTransaction | null> {
    const template = this.templates.get(id);
    if (!template || template.userId !== userId) {
      return null;
    }
    return template;
  }

  async findDueBy(date: Date): Promise<RecurringTransaction[]> {
    return [...this.templates.values()].filter((template) => template.nextDueDate.getTime() <= date.getTime());
  }

  async recordOccurrences(id: string, drafts: OccurrenceDraft[], previousNextDueDate: Date, nextDueDate: Date): Promise<number> {
    const existing = this.occurrencesKeptAfterStop.get(id) ?? [];
    const datesTakenByUniqueConstraint = new Set(existing.map((occurrence) => occurrence.transactionDate.getTime()));

    let createdCount = 0;
    for (const draft of drafts) {
      if (datesTakenByUniqueConstraint.has(draft.transactionDate.getTime())) {
        continue;
      }
      existing.push({ id: crypto.randomUUID(), transactionDate: draft.transactionDate, listId: draft.listId });
      datesTakenByUniqueConstraint.add(draft.transactionDate.getTime());
      createdCount += 1;
    }
    this.occurrencesKeptAfterStop.set(id, existing);

    const template = this.templates.get(id);
    if (template && template.nextDueDate.getTime() === previousNextDueDate.getTime()) {
      this.templates.set(id, { ...template, nextDueDate });
    }

    return createdCount;
  }

  async deleteOwned(id: string, userId: string): Promise<boolean> {
    const template = this.templates.get(id);
    if (!template || template.userId !== userId) {
      return false;
    }
    this.templates.delete(id);
    return true;
  }

  seedTemplate(template: RecurringTransaction, firstOccurrenceListId: string): void {
    this.templates.set(template.id, template);
    this.occurrencesKeptAfterStop.set(template.id, [
      { id: crypto.randomUUID(), transactionDate: template.anchorDate, listId: firstOccurrenceListId },
    ]);
  }

  occurrenceCount(id: string): number {
    return this.occurrencesKeptAfterStop.get(id)?.length ?? 0;
  }

  occurrenceListIds(id: string): string[] {
    return (this.occurrencesKeptAfterStop.get(id) ?? []).map((occurrence) => occurrence.listId);
  }
}
