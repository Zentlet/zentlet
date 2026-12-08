import { describe, expect, it, vi } from 'vitest';

import { CreateTransactionUseCase } from '../../../transaction/application/use-cases/create-transaction/create-transaction.use-case';
import type { CreateTransactionInput } from '../../../transaction/application/use-cases/create-transaction/create-transaction.input';
import type { CreateTransactionOutput } from '../../../transaction/application/use-cases/create-transaction/create-transaction.output';
import { buildInMemoryTransactionWorld } from '../../../transaction/testing/in-memory-transaction-world';
import { TransactionInboxLedger } from './transaction-inbox-ledger';

const draft = {
  userId: 'user-1',
  description: 'Almuerzo',
  amount: 14.5,
  type: 'expense' as const,
  categoryId: 'food',
  transactionDate: new Date('2026-09-24'),
  reference: '576278',
};

function buildLedger() {
  const execute = vi.fn(
    async (input: CreateTransactionInput): Promise<CreateTransactionOutput> => ({
      created: true,
      transaction: {
        id: input.id ?? 'generated-id',
        userId: input.userId,
        type: input.type,
        amount: input.amount,
        categoryId: input.categoryId,
        description: input.description ?? null,
        reference: input.reference ?? null,
        transactionDate: input.transactionDate,
        recurringTransactionId: null,
        listId: 'private-list-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    }),
  );
  const ledger = new TransactionInboxLedger({ execute } as unknown as CreateTransactionUseCase);
  return { ledger, execute };
}

describe('TransactionInboxLedger', () => {
  it('creates the transaction under the given id so a retried accept reuses it', async () => {
    const { ledger, execute } = buildLedger();

    await ledger.record('inbox-item-1', draft);

    expect(execute).toHaveBeenCalledWith({ id: 'inbox-item-1', ...draft });
  });

  it('returns the transaction as the ledger stored it, list placement included', async () => {
    const { ledger } = buildLedger();

    const recorded = await ledger.record('inbox-item-1', draft);

    expect(recorded).toEqual({
      id: 'inbox-item-1',
      description: 'Almuerzo',
      amount: 14.5,
      type: 'expense',
      categoryId: 'food',
      transactionDate: new Date('2026-09-24'),
      reference: '576278',
      recurringTransactionId: null,
      listId: 'private-list-1',
    });
  });

  describe('with the real transaction creation', () => {
    function buildRealLedger() {
      const world = buildInMemoryTransactionWorld();
      world.seedCategory({ id: 'food', ownerId: 'user-1' });
      const createTransaction = new CreateTransactionUseCase(
        world.transactions,
        world.lists,
        world.categoryOwnership,
        world.recurringSeries,
        world.budgetMonitor,
      );
      return { ledger: new TransactionInboxLedger(createTransaction), world };
    }

    it('schedules a budget check for the category of an accepted expense, like apps/web', async () => {
      const { ledger, world } = buildRealLedger();

      await ledger.record('inbox-item-1', draft);

      expect(world.budgetMonitor.scheduledChecks).toEqual([{ userId: 'user-1', categoryId: 'food' }]);
    });

    it('schedules no budget check for an accepted income or for a retried accept', async () => {
      const { ledger, world } = buildRealLedger();
      await ledger.record('inbox-item-1', { ...draft, type: 'income' });

      await ledger.record('inbox-item-1', { ...draft, type: 'income' });

      expect(world.budgetMonitor.scheduledChecks).toEqual([]);
    });
  });
});
