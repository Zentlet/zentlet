import { describe, expect, it, vi } from 'vitest';

import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import type { RecurringTransaction } from '../../../domain/recurring-transaction/recurring-transaction';
import { RecordingBudgetMonitorAdapter } from '../../../infrastructure/budget-monitor/recording-budget-monitor.adapter';
import { InMemoryPrivateListAdapter } from '../../../infrastructure/private-list/in-memory-private-list.adapter';
import { InMemoryRecurringTransactionRepository } from '../../../infrastructure/recurring-transaction/in-memory-recurring-transaction.repository';
import { InMemoryUserTimezoneAdapter } from '../../../infrastructure/user-timezone/in-memory-user-timezone.adapter';
import { MaterializeDueTransactionsUseCase } from './materialize-due-transactions.use-case';

const USER_ID = 'user-1';
const FIRST_OCCURRENCE_LIST_ID = 'shared-list-1';

function template(overrides: Partial<RecurringTransaction> = {}): RecurringTransaction {
  const now = new Date();
  return {
    id: 'rec-1',
    userId: USER_ID,
    type: 'expense',
    amount: 45,
    description: 'Netflix',
    categoryId: 'category-1',
    frequency: 'MONTHLY',
    anchorDate: new Date('2026-09-06T00:00:00.000Z'),
    nextDueDate: new Date('2026-10-06T00:00:00.000Z'),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeUseCase() {
  const recurringTransactionRepository = new InMemoryRecurringTransactionRepository();
  const userTimezone = new InMemoryUserTimezoneAdapter();
  const privateList = new InMemoryPrivateListAdapter();
  const logger = new FakeLogger();
  const budgetMonitor = new RecordingBudgetMonitorAdapter();
  const useCase = new MaterializeDueTransactionsUseCase(recurringTransactionRepository, userTimezone, privateList, budgetMonitor, logger);
  return { useCase, recurringTransactionRepository, userTimezone, privateList, budgetMonitor, logger };
}

describe('MaterializeDueTransactionsUseCase', () => {
  it('generates every missed occurrence and advances nextDueDate past the last one', async () => {
    const { useCase, recurringTransactionRepository } = makeUseCase();
    recurringTransactionRepository.seedTemplate(template(), FIRST_OCCURRENCE_LIST_ID);

    const result = await useCase.execute({ now: new Date('2026-12-06T00:00:00.000Z') });

    expect(result).toEqual({ created: 3, failed: 0 });
    const due = await recurringTransactionRepository.findDueBy(new Date('2027-01-06T00:00:00.000Z'));
    expect(due[0]?.nextDueDate.toISOString().slice(0, 10)).toBe('2027-01-06');
  });

  it("records every generated occurrence in the user's private list", async () => {
    const { useCase, recurringTransactionRepository, privateList } = makeUseCase();
    recurringTransactionRepository.seedTemplate(template(), FIRST_OCCURRENCE_LIST_ID);

    await useCase.execute({ now: new Date('2026-11-06T00:00:00.000Z') });

    const privateListId = await privateList.idFor(USER_ID);
    expect(recurringTransactionRepository.occurrenceListIds('rec-1')).toEqual([
      FIRST_OCCURRENCE_LIST_ID,
      privateListId,
      privateListId,
    ]);
  });

  it("generates an occurrence once it is due in the user's own timezone, even before it is due in UTC", async () => {
    const { useCase, recurringTransactionRepository, userTimezone } = makeUseCase();
    userTimezone.seedTimezone(USER_ID, 'Pacific/Kiritimati');
    recurringTransactionRepository.seedTemplate(template(), FIRST_OCCURRENCE_LIST_ID);

    const result = await useCase.execute({ now: new Date('2026-10-05T20:00:00.000Z') });

    expect(result).toEqual({ created: 1, failed: 0 });
  });

  it("waits until the occurrence is due in the user's own timezone, even after it is due in UTC", async () => {
    const { useCase, recurringTransactionRepository, userTimezone } = makeUseCase();
    userTimezone.seedTimezone(USER_ID, 'America/Lima');
    recurringTransactionRepository.seedTemplate(template(), FIRST_OCCURRENCE_LIST_ID);

    const result = await useCase.execute({ now: new Date('2026-10-06T03:00:00.000Z') });

    expect(result).toEqual({ created: 0, failed: 0 });
    const due = await recurringTransactionRepository.findDueBy(new Date('2026-10-06T00:00:00.000Z'));
    expect(due[0]?.nextDueDate.toISOString().slice(0, 10)).toBe('2026-10-06');
  });

  it('does nothing when no template is due', async () => {
    const { useCase, recurringTransactionRepository } = makeUseCase();
    recurringTransactionRepository.seedTemplate(
      template({ nextDueDate: new Date('2027-01-01T00:00:00.000Z') }),
      FIRST_OCCURRENCE_LIST_ID,
    );

    const result = await useCase.execute({ now: new Date('2026-12-06T00:00:00.000Z') });

    expect(result).toEqual({ created: 0, failed: 0 });
  });

  it('schedules one budget check for the owner and category of a template that created expenses', async () => {
    const { useCase, recurringTransactionRepository, budgetMonitor } = makeUseCase();
    recurringTransactionRepository.seedTemplate(template(), FIRST_OCCURRENCE_LIST_ID);

    await useCase.execute({ now: new Date('2026-12-06T00:00:00.000Z') });

    expect(budgetMonitor.scheduledChecks).toEqual([{ userId: USER_ID, categoryId: 'category-1' }]);
  });

  it('schedules no budget check for an income template or when nothing new was created', async () => {
    const { useCase, recurringTransactionRepository, budgetMonitor } = makeUseCase();
    recurringTransactionRepository.seedTemplate(template({ id: 'rec-income', type: 'income' }), FIRST_OCCURRENCE_LIST_ID);
    recurringTransactionRepository.seedTemplate(template({ id: 'rec-expense' }), FIRST_OCCURRENCE_LIST_ID);
    const now = new Date('2026-10-06T00:00:00.000Z');
    await useCase.execute({ now });
    budgetMonitor.scheduledChecks.length = 0;

    await useCase.execute({ now });

    expect(budgetMonitor.scheduledChecks).toEqual([]);
  });

  it('never double-generates an occurrence it already created when run again for the same date', async () => {
    const { useCase, recurringTransactionRepository } = makeUseCase();
    recurringTransactionRepository.seedTemplate(template(), FIRST_OCCURRENCE_LIST_ID);
    const now = new Date('2026-10-06T00:00:00.000Z');

    const first = await useCase.execute({ now });
    const second = await useCase.execute({ now });

    expect(first.created).toBe(1);
    expect(second.created).toBe(0);
  });

  it("relies on the in-memory fake's simulated unique-constraint guard directly", async () => {
    const { recurringTransactionRepository } = makeUseCase();
    recurringTransactionRepository.seedTemplate(template(), FIRST_OCCURRENCE_LIST_ID);

    const occurrence = {
      userId: USER_ID,
      type: 'expense' as const,
      amount: 45,
      description: 'Netflix',
      categoryId: 'category-1',
      transactionDate: new Date('2026-10-06T00:00:00.000Z'),
      recurringTransactionId: 'rec-1',
      listId: FIRST_OCCURRENCE_LIST_ID,
    };

    const first = await recurringTransactionRepository.recordOccurrences('rec-1', [occurrence], template().nextDueDate, new Date('2026-11-06'));
    const second = await recurringTransactionRepository.recordOccurrences('rec-1', [occurrence], template().nextDueDate, new Date('2026-11-06'));

    expect(first).toBe(1);
    expect(second).toBe(0);
  });

  it('a stale concurrent run cannot regress nextDueDate once another run already advanced it', async () => {
    const { recurringTransactionRepository } = makeUseCase();
    recurringTransactionRepository.seedTemplate(template(), FIRST_OCCURRENCE_LIST_ID);
    const staleReadNextDueDate = template().nextDueDate;

    await recurringTransactionRepository.recordOccurrences('rec-1', [], staleReadNextDueDate, new Date('2026-11-06T00:00:00.000Z'));
    await recurringTransactionRepository.recordOccurrences('rec-1', [], staleReadNextDueDate, new Date('2026-10-13T00:00:00.000Z'));

    const due = await recurringTransactionRepository.findDueBy(new Date('2027-01-01T00:00:00.000Z'));
    expect(due[0]?.nextDueDate.toISOString()).toBe('2026-11-06T00:00:00.000Z');
  });

  it('caps a long-overdue template at the 60-occurrence limit and catches up on the next run', async () => {
    const { useCase, recurringTransactionRepository } = makeUseCase();
    recurringTransactionRepository.seedTemplate(
      template({
        frequency: 'WEEKLY',
        anchorDate: new Date('2020-01-01T00:00:00.000Z'),
        nextDueDate: new Date('2020-01-08T00:00:00.000Z'),
      }),
      FIRST_OCCURRENCE_LIST_ID,
    );
    const now = new Date('2026-12-06T00:00:00.000Z');

    const first = await useCase.execute({ now });
    expect(first.created).toBe(60);

    const second = await useCase.execute({ now });
    expect(second.created).toBe(60);
  });

  it('records a failure without aborting other templates and logs it with the owner', async () => {
    const { useCase, recurringTransactionRepository, logger } = makeUseCase();
    recurringTransactionRepository.seedTemplate(template({ id: 'rec-1' }), FIRST_OCCURRENCE_LIST_ID);
    recurringTransactionRepository.seedTemplate(template({ id: 'rec-2' }), FIRST_OCCURRENCE_LIST_ID);
    const failure = new Error('db down');
    const failingSpy = vi
      .spyOn(recurringTransactionRepository, 'recordOccurrences')
      .mockImplementationOnce(() => Promise.reject(failure));
    const errorSpy = vi.spyOn(logger, 'error');

    const result = await useCase.execute({ now: new Date('2026-10-06T00:00:00.000Z') });

    expect(result).toEqual({ created: 1, failed: 1 });
    expect(errorSpy).toHaveBeenCalledWith(
      { userId: USER_ID, recurringTransactionId: 'rec-1', error: failure },
      'recurring.materialize_failed',
    );
    failingSpy.mockRestore();
  });
});
