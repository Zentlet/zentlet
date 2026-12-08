import { describe, expect, it } from 'vitest';
import { TransactionListIdTakenError } from '../../../domain/transaction-list.errors';
import { InMemoryAccountCurrencyAdapter } from '../../../infrastructure/account-currency/in-memory-account-currency.adapter';
import { InMemoryTransactionStore } from '../../../infrastructure/in-memory-transaction.store';
import { InMemoryTransactionListRepository } from '../../../infrastructure/transaction-list/in-memory-transaction-list.repository';
import { CreateTransactionListUseCase } from './create-transaction-list.use-case';

const USER_ID = 'user-1';

function baseInput(overrides: Partial<Parameters<CreateTransactionListUseCase['execute']>[0]> = {}) {
  return {
    id: crypto.randomUUID(),
    userId: USER_ID,
    name: 'Trip to Cusco',
    icon: '🏔️',
    color: '#D6E8F7',
    description: null,
    ...overrides,
  };
}

function makeUseCase() {
  const store = new InMemoryTransactionStore();
  const transactionListRepository = new InMemoryTransactionListRepository(store);
  const accountCurrency = new InMemoryAccountCurrencyAdapter(store);
  return {
    useCase: new CreateTransactionListUseCase(transactionListRepository, accountCurrency),
    transactionListRepository,
    accountCurrency,
  };
}

describe('CreateTransactionListUseCase', () => {
  it('creates a shared list with the caller as owner', async () => {
    const { useCase, transactionListRepository } = makeUseCase();
    const input = baseInput();

    const result = await useCase.execute(input);

    expect(result.created).toBe(true);
    expect(result.list.ownerId).toBe(USER_ID);
    expect(result.list.privateOwnerId).toBeNull();

    const membership = await transactionListRepository.findMembership(input.id, USER_ID);
    expect(membership?.role).toBe('owner');
  });

  it("takes the list currency from the caller's account currency", async () => {
    const { useCase, accountCurrency } = makeUseCase();
    accountCurrency.seedAccountCurrency(USER_ID, 'USD');

    const result = await useCase.execute(baseInput());

    expect(result.list.currency).toBe('USD');
  });

  it('returns a fresh overview for a new list: owner role, one member, zero totals', async () => {
    const { useCase } = makeUseCase();

    const result = await useCase.execute(baseInput({ description: 'Shared trip' }));

    expect(result.list).toMatchObject({
      description: 'Shared trip',
      role: 'owner',
      memberCount: 1,
      count: 0,
      expenseTotal: 0,
      incomeTotal: 0,
    });
  });

  it('is idempotent: retrying with the same id and user returns the existing list', async () => {
    const { useCase } = makeUseCase();
    const input = baseInput();

    const first = await useCase.execute(input);
    const second = await useCase.execute({ ...input, name: 'Different name' });

    expect(second.created).toBe(false);
    expect(second.list).toEqual(first.list);
  });

  it('rejects an id that already belongs to another user', async () => {
    const { useCase } = makeUseCase();
    const input = baseInput();

    await useCase.execute(input);

    await expect(useCase.execute({ ...input, userId: 'user-2' })).rejects.toThrow(TransactionListIdTakenError);
  });

  it('never hands the winner\'s list to the loser when two users race to create the same id', async () => {
    const { useCase } = makeUseCase();
    const id = crypto.randomUUID();

    const results = await Promise.allSettled([
      useCase.execute(baseInput({ id, userId: 'user-1' })),
      useCase.execute(baseInput({ id, userId: 'user-2' })),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(TransactionListIdTakenError);

    const winnerOutput = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<CreateTransactionListUseCase['execute']>>>).value;
    expect(winnerOutput.created).toBe(true);
    expect(['user-1', 'user-2']).toContain(winnerOutput.list.ownerId);
  });
});
