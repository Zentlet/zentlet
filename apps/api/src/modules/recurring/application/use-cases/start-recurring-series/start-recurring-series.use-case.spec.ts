import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CategoryNotOwnedError, InvalidRecurringAmountError } from '../../../domain/recurring.errors';
import { InMemoryCategoryOwnershipAdapter } from '../../../infrastructure/category-ownership/in-memory-category-ownership.adapter';
import { InMemoryRecurringTransactionRepository } from '../../../infrastructure/recurring-transaction/in-memory-recurring-transaction.repository';
import { InMemoryUserTimezoneAdapter } from '../../../infrastructure/user-timezone/in-memory-user-timezone.adapter';
import { StartRecurringSeriesUseCase } from './start-recurring-series.use-case';

const USER_ID = 'user-1';
const CATEGORY_ID = 'category-1';
const LIST_ID = 'list-1';

function makeUseCase(ownedCategoryIds: Set<string> = new Set([CATEGORY_ID])) {
  const recurringTransactionRepository = new InMemoryRecurringTransactionRepository();
  const categoryOwnership = new InMemoryCategoryOwnershipAdapter();
  for (const categoryId of ownedCategoryIds) {
    categoryOwnership.seedOwnedCategory(categoryId, USER_ID);
  }
  const userTimezone = new InMemoryUserTimezoneAdapter();
  return {
    useCase: new StartRecurringSeriesUseCase(recurringTransactionRepository, categoryOwnership, userTimezone),
    recurringTransactionRepository,
    userTimezone,
  };
}

function baseInput(overrides: Partial<Parameters<StartRecurringSeriesUseCase['execute']>[0]> = {}) {
  return {
    userId: USER_ID,
    type: 'expense' as const,
    amount: 45,
    categoryId: CATEGORY_ID,
    frequency: 'MONTHLY' as const,
    anchorDate: new Date('2026-01-31T00:00:00.000Z'),
    listId: LIST_ID,
    ...overrides,
  };
}

describe('StartRecurringSeriesUseCase', () => {
  let setup: ReturnType<typeof makeUseCase>;

  beforeEach(() => {
    setup = makeUseCase();
  });

  it('creates the template and its first occurrence on the anchor date', async () => {
    const { useCase } = setup;

    const result = await useCase.execute(baseInput());

    expect(result.recurringTransaction.userId).toBe(USER_ID);
    expect(result.recurringTransaction.anchorDate.toISOString().slice(0, 10)).toBe('2026-01-31');
    expect(result.transactionId).toBeTruthy();
  });

  it('records the first occurrence under the id the caller chose', async () => {
    const { useCase } = setup;
    const firstTransactionId = crypto.randomUUID();

    const result = await useCase.execute(baseInput({ firstTransactionId, reference: 'Gym' }));

    expect(result.transactionId).toBe(firstTransactionId);
  });

  it('never backfills past periods for a backdated anchor: the first due date is strictly after today', async () => {
    const { useCase } = setup;
    const todayUtc = new Date(new Date().toISOString().slice(0, 10));
    const farInThePast = new Date('2020-01-31T00:00:00.000Z');

    const result = await useCase.execute(baseInput({ anchorDate: farInThePast }));

    expect(result.recurringTransaction.nextDueDate.getTime()).toBeGreaterThan(todayUtc.getTime());
  });

  it('computes the first due date as the next occurrence strictly after a future anchor', async () => {
    const { useCase } = setup;
    const future = new Date(Date.now() + 365 * 86_400_000);

    const result = await useCase.execute(baseInput({ anchorDate: future }));

    expect(result.recurringTransaction.nextDueDate.getTime()).toBeGreaterThan(
      result.recurringTransaction.anchorDate.getTime(),
    );
  });

  it('persists the first transaction in the caller-resolved list', async () => {
    const { useCase, recurringTransactionRepository } = setup;

    const result = await useCase.execute(baseInput());

    expect(recurringTransactionRepository.occurrenceListIds(result.recurringTransaction.id)).toEqual([LIST_ID]);
  });

  describe("with today taken from the user's own timezone", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('skips the occurrence that is already today for the user even though it is still tomorrow in UTC', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-10-05T20:00:00.000Z'));
      const { useCase, userTimezone } = setup;
      userTimezone.seedTimezone(USER_ID, 'Pacific/Kiritimati');

      const result = await useCase.execute(baseInput({ anchorDate: new Date('2026-09-06T00:00:00.000Z') }));

      expect(result.recurringTransaction.nextDueDate.toISOString().slice(0, 10)).toBe('2026-11-06');
    });

    it('keeps the occurrence that is still tomorrow for the user even though it is already today in UTC', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-10-06T03:00:00.000Z'));
      const { useCase, userTimezone } = setup;
      userTimezone.seedTimezone(USER_ID, 'America/Lima');

      const result = await useCase.execute(baseInput({ anchorDate: new Date('2026-09-06T00:00:00.000Z') }));

      expect(result.recurringTransaction.nextDueDate.toISOString().slice(0, 10)).toBe('2026-10-06');
    });
  });

  it('rejects a non-positive amount', async () => {
    const { useCase } = setup;

    await expect(useCase.execute(baseInput({ amount: 0 }))).rejects.toThrow(InvalidRecurringAmountError);
    await expect(useCase.execute(baseInput({ amount: -5 }))).rejects.toThrow(InvalidRecurringAmountError);
  });

  it('rejects a category that does not belong to the user', async () => {
    const setupWithoutCategory = makeUseCase(new Set());

    await expect(setupWithoutCategory.useCase.execute(baseInput())).rejects.toThrow(CategoryNotOwnedError);
  });
});
