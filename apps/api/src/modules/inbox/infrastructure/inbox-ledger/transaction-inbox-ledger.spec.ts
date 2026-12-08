import { describe, expect, it, vi } from 'vitest';

import type { CreateTransactionUseCase } from '../../../transaction/index';
import type { CreateTransactionInput } from '../../../transaction/application/use-cases/create-transaction/create-transaction.input';
import type { CreateTransactionOutput } from '../../../transaction/application/use-cases/create-transaction/create-transaction.output';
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
});
