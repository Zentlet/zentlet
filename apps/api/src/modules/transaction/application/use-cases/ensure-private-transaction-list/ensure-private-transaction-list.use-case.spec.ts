import { describe, expect, it } from 'vitest';
import { InMemoryTransactionListRepository } from '../../../infrastructure/transaction-list/in-memory-transaction-list.repository';
import { EnsurePrivateTransactionListUseCase } from './ensure-private-transaction-list.use-case';

const USER_ID = 'user-1';

describe('EnsurePrivateTransactionListUseCase', () => {
  it('creates a private list for a user that has none', async () => {
    const transactionListRepository = new InMemoryTransactionListRepository();
    const useCase = new EnsurePrivateTransactionListUseCase(transactionListRepository);

    await useCase.execute(USER_ID);

    const privateList = await transactionListRepository.findPrivateList(USER_ID);
    expect(privateList).not.toBeNull();
    expect(privateList?.ownerId).toBe(USER_ID);
  });

  it('is idempotent: calling it again for the same user keeps the same list', async () => {
    const transactionListRepository = new InMemoryTransactionListRepository();
    const useCase = new EnsurePrivateTransactionListUseCase(transactionListRepository);

    await useCase.execute(USER_ID);
    const first = await transactionListRepository.findPrivateList(USER_ID);

    await useCase.execute(USER_ID);
    const second = await transactionListRepository.findPrivateList(USER_ID);

    expect(second?.id).toBe(first?.id);
  });
});
