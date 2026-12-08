import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../../domain/transaction/transaction';
import { InvalidTransactionCursorError } from '../../../domain/transaction/transaction.errors';
import { InMemoryTransactionRepository } from '../../../infrastructure/transaction/in-memory-transaction.repository';
import { ListTransactionsUseCase } from './list-transactions.use-case';

const USER_ID = 'user-1';

async function seedTransactions(repository: InMemoryTransactionRepository, count: number): Promise<Transaction[]> {
  const transactions: Transaction[] = [];
  for (let index = 0; index < count; index += 1) {
    const day = String(index + 1).padStart(2, '0');
    const transaction: Transaction = {
      id: `tx-${index}`,
      userId: USER_ID,
      type: 'expense',
      amount: 10 + index,
      categoryId: 'category-1',
      description: null,
      reference: null,
      transactionDate: new Date(`2024-01-${day}`),
      recurringTransactionId: null,
      listId: 'list-1',
      createdAt: new Date(`2024-01-${day}T00:00:00Z`),
      updatedAt: new Date(`2024-01-${day}T00:00:00Z`),
    };
    await repository.create(transaction);
    transactions.push(transaction);
  }
  return transactions;
}

describe('ListTransactionsUseCase', () => {
  it('returns the most recent transactions first', async () => {
    const transactionRepository = new InMemoryTransactionRepository();
    await seedTransactions(transactionRepository, 3);
    const useCase = new ListTransactionsUseCase(transactionRepository);

    const result = await useCase.execute({ userId: USER_ID, limit: 10 });

    expect(result.transactions.map((transaction) => transaction.id)).toEqual(['tx-2', 'tx-1', 'tx-0']);
    expect(result.nextCursor).toBeNull();
  });

  it('paginates with a cursor and eventually reaches the end', async () => {
    const transactionRepository = new InMemoryTransactionRepository();
    await seedTransactions(transactionRepository, 3);
    const useCase = new ListTransactionsUseCase(transactionRepository);

    const firstPage = await useCase.execute({ userId: USER_ID, limit: 2 });
    expect(firstPage.transactions.map((transaction) => transaction.id)).toEqual(['tx-2', 'tx-1']);
    expect(firstPage.nextCursor).not.toBeNull();

    const secondPage = await useCase.execute({ userId: USER_ID, limit: 2, cursor: firstPage.nextCursor ?? undefined });
    expect(secondPage.transactions.map((transaction) => transaction.id)).toEqual(['tx-0']);
    expect(secondPage.nextCursor).toBeNull();
  });

  it('rejects a malformed cursor', async () => {
    const transactionRepository = new InMemoryTransactionRepository();
    const useCase = new ListTransactionsUseCase(transactionRepository);

    await expect(useCase.execute({ userId: USER_ID, cursor: 'not-a-cursor', limit: 10 })).rejects.toThrow(InvalidTransactionCursorError);
  });

  it('scopes results to the requesting user', async () => {
    const transactionRepository = new InMemoryTransactionRepository();
    await seedTransactions(transactionRepository, 2);
    const useCase = new ListTransactionsUseCase(transactionRepository);

    const result = await useCase.execute({ userId: 'someone-else', limit: 10 });

    expect(result.transactions).toEqual([]);
  });

  it('treats the before bound as exclusive and from as inclusive', async () => {
    const transactionRepository = new InMemoryTransactionRepository();
    await seedTransactions(transactionRepository, 4);
    const useCase = new ListTransactionsUseCase(transactionRepository);

    const result = await useCase.execute({
      userId: USER_ID,
      from: new Date('2024-01-02'),
      before: new Date('2024-01-04'),
      limit: 10,
    });

    expect(result.transactions.map((transaction) => transaction.id)).toEqual(['tx-2', 'tx-1']);
  });

  it('searches the description case-insensitively', async () => {
    const transactionRepository = new InMemoryTransactionRepository();
    const [first, second] = await seedTransactions(transactionRepository, 2);
    await transactionRepository.update(first?.id ?? '', USER_ID, { description: 'Weekly GROCERIES' });
    await transactionRepository.update(second?.id ?? '', USER_ID, { description: 'Cinema' });
    const useCase = new ListTransactionsUseCase(transactionRepository);

    const result = await useCase.execute({ userId: USER_ID, search: 'groceries', limit: 10 });

    expect(result.transactions.map((transaction) => transaction.id)).toEqual(['tx-0']);
  });

  it('accepts a cursor encoded in the apps/web format', async () => {
    const transactionRepository = new InMemoryTransactionRepository();
    await seedTransactions(transactionRepository, 3);
    const useCase = new ListTransactionsUseCase(transactionRepository);
    const webCursor = Buffer.from(
      JSON.stringify({ date: '2024-01-03', createdAt: '2024-01-03T00:00:00.000Z', id: 'tx-2' }),
    ).toString('base64url');

    const result = await useCase.execute({ userId: USER_ID, cursor: webCursor, limit: 10 });

    expect(result.transactions.map((transaction) => transaction.id)).toEqual(['tx-1', 'tx-0']);
  });
});
