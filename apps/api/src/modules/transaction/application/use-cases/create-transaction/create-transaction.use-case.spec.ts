import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidTransactionAmountError, TransactionIdTakenError } from '../../../domain/transaction/transaction.errors';
import { RecordingBudgetMonitorAdapter } from '../../../infrastructure/budget-monitor/recording-budget-monitor.adapter';
import { InMemoryCategoryOwnershipAdapter } from '../../../infrastructure/in-memory-category-ownership.adapter';
import { InMemoryRecurringSeriesAdapter } from '../../../infrastructure/recurring-series/in-memory-recurring-series.adapter';
import { InMemoryTransactionListRepository } from '../../../infrastructure/transaction-list/in-memory-transaction-list.repository';
import { InMemoryTransactionRepository } from '../../../infrastructure/transaction/in-memory-transaction.repository';
import { CreateTransactionUseCase } from './create-transaction.use-case';

const USER_ID = 'user-1';
const CATEGORY_ID = 'category-1';

function makeUseCase(ownsCategory = true) {
  const transactionRepository = new InMemoryTransactionRepository();
  const transactionListRepository = new InMemoryTransactionListRepository();
  const categoryOwnership = new InMemoryCategoryOwnershipAdapter();
  if (ownsCategory) {
    categoryOwnership.seedOwnedCategory(CATEGORY_ID, USER_ID);
  }

  const recurringSeries = new InMemoryRecurringSeriesAdapter(transactionRepository);

  return {
    useCase: new CreateTransactionUseCase(
      transactionRepository,
      transactionListRepository,
      categoryOwnership,
      recurringSeries,
      new RecordingBudgetMonitorAdapter(),
    ),
    transactionRepository,
    transactionListRepository,
    recurringSeries,
  };
}

function baseInput(overrides: Partial<Parameters<CreateTransactionUseCase['execute']>[0]> = {}) {
  return {
    userId: USER_ID,
    type: 'expense' as const,
    amount: 100,
    categoryId: CATEGORY_ID,
    transactionDate: new Date('2024-01-15'),
    ...overrides,
  };
}

describe('CreateTransactionUseCase', () => {
  let setup: ReturnType<typeof makeUseCase>;

  beforeEach(() => {
    setup = makeUseCase();
  });

  it('creates a transaction and places it in the caller private list when none was requested', async () => {
    const { useCase, transactionListRepository } = setup;

    const result = await useCase.execute(baseInput());

    expect(result.created).toBe(true);
    expect(result.transaction.userId).toBe(USER_ID);
    expect(result.transaction.amount).toBe(100);

    const privateList = await transactionListRepository.findPrivateList(USER_ID);
    expect(privateList?.id).toBe(result.transaction.listId);
  });

  it('is idempotent: retrying with the same id and user returns the existing transaction', async () => {
    const { useCase } = setup;
    const id = crypto.randomUUID();

    const first = await useCase.execute(baseInput({ id }));
    const second = await useCase.execute(baseInput({ id, amount: 999 }));

    expect(second.created).toBe(false);
    expect(second.transaction).toEqual(first.transaction);
  });

  it('rejects an id that already belongs to another user', async () => {
    const { useCase } = setup;
    const id = crypto.randomUUID();

    await useCase.execute(baseInput({ id }));

    await expect(useCase.execute(baseInput({ id, userId: 'user-2' }))).rejects.toThrow(TransactionIdTakenError);
  });

  it('rejects a non-positive amount', async () => {
    const { useCase } = setup;

    await expect(useCase.execute(baseInput({ amount: 0 }))).rejects.toThrow(InvalidTransactionAmountError);
    await expect(useCase.execute(baseInput({ amount: -5 }))).rejects.toThrow(InvalidTransactionAmountError);
  });

  it('rejects a category that does not belong to the user', async () => {
    const setupWithoutCategory = makeUseCase(false);

    await expect(setupWithoutCategory.useCase.execute(baseInput())).rejects.toThrow(/category/i);
  });

  it('reuses the same private list across separate transactions for the same user', async () => {
    const { useCase, transactionListRepository } = setup;

    const first = await useCase.execute(baseInput());
    const second = await useCase.execute(baseInput());

    const privateList = await transactionListRepository.findPrivateList(USER_ID);
    expect(first.transaction.listId).toBe(privateList?.id);
    expect(second.transaction.listId).toBe(privateList?.id);
  });

  it('never fails on a concurrent private-list creation race: both transactions land in the same list', async () => {
    const { useCase } = setup;

    const [first, second] = await Promise.all([
      useCase.execute(baseInput({ id: crypto.randomUUID() })),
      useCase.execute(baseInput({ id: crypto.randomUUID() })),
    ]);

    expect(first.transaction.listId).toBe(second.transaction.listId);
  });

  describe('with a recurrence', () => {
    it('starts a series whose first occurrence keeps the client id and lands in the private list', async () => {
      const { useCase, transactionListRepository, recurringSeries } = setup;
      const id = crypto.randomUUID();

      const result = await useCase.execute(baseInput({ id, recurrence: 'MONTHLY', listId: crypto.randomUUID() }));

      const privateList = await transactionListRepository.findPrivateList(USER_ID);
      expect(result.created).toBe(true);
      expect(result.transaction.id).toBe(id);
      expect(result.transaction.recurringTransactionId).not.toBeNull();
      expect(result.transaction.listId).toBe(privateList?.id);
      expect(recurringSeries.startedSeries).toEqual([{ firstTransactionId: id, frequency: 'MONTHLY' }]);
    });

    it('starts no series for a one-off transaction', async () => {
      const { useCase, recurringSeries } = setup;

      const result = await useCase.execute(baseInput());

      expect(result.transaction.recurringTransactionId).toBeNull();
      expect(recurringSeries.startedSeries).toEqual([]);
    });
  });
});
