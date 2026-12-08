import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type { ListCategoriesUseCase } from '../../../category/index';
import type { Category } from '../../../category/domain/category';
import type { DeleteTransactionUseCase } from '../../../transaction/application/use-cases/delete-transaction/delete-transaction.use-case';
import type { SummarizeTransactionsByCategoryUseCase } from '../../../transaction/application/use-cases/summarize-transactions-by-category/summarize-transactions-by-category.use-case';
import { CategoryNotOwnedError, TransactionNotFoundError } from '../../../transaction/domain/transaction/transaction.errors';
import type { CreateTransactionUseCase } from '../../../transaction/index';
import { GetUserPreferenceUseCase } from '../../../user-preference/application/use-cases/get-user-preference/get-user-preference.use-case';
import { InMemoryUserPreferenceRepository } from '../../../user-preference/infrastructure/in-memory-user-preference.repository';
import { InMemoryUserRepository } from '../../../user/infrastructure/in-memory-user.repository';
import { TransactionWhatsappLedger, WhatsappUserNotFoundError } from './transaction-whatsapp-ledger';

const USER_ID = 'user-1';

function category(id: string, name: string): Category {
  return {
    id,
    userId: USER_ID,
    name,
    icon: 'tag',
    color: '#000',
    description: null,
    aiSuggestions: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

async function buildLedger() {
  const users = new InMemoryUserRepository();
  await users.create({
    id: USER_ID,
    email: 'ana@example.com',
    name: 'Ana María Pérez',
    emailVerified: true,
    image: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const preferences = new InMemoryUserPreferenceRepository();
  const listCategories = {
    execute: vi.fn(async () => [category('newest', 'Ocio'), category('food', 'Comida'), category('transport', 'Transporte')]),
  };
  const createTransaction = { execute: vi.fn(async () => ({ created: true })) };
  const deleteTransaction = { execute: vi.fn(async (_input: { id: string; userId: string }) => undefined) };
  const summarizeTransactionsByCategory = {
    execute: vi.fn(async () => ({
      count: 2,
      expenseTotal: 30,
      incomeTotal: 0,
      byCategory: { food: { expense: 30, income: 0 } },
      presentIds: [],
    })),
  };
  const groupBy = vi.fn(async () => [
    { categoryId: 'transport', _count: { _all: 5 } },
    { categoryId: 'food', _count: { _all: 2 } },
  ]);
  const prisma = { transaction: { groupBy } } as unknown as PrismaService;

  const ledger = new TransactionWhatsappLedger(
    users,
    new GetUserPreferenceUseCase(preferences),
    listCategories as unknown as ListCategoriesUseCase,
    createTransaction as unknown as CreateTransactionUseCase,
    deleteTransaction as unknown as DeleteTransactionUseCase,
    summarizeTransactionsByCategory as unknown as SummarizeTransactionsByCategoryUseCase,
    prisma,
  );
  return { ledger, preferences, createTransaction, deleteTransaction, summarizeTransactionsByCategory, groupBy };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('TransactionWhatsappLedger.profile', () => {
  it('uses the first name, Spanish, soles and the Lima date when the user has no preferences', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-16T03:00:00.000Z'));
    const { ledger } = await buildLedger();

    expect(await ledger.profile(USER_ID)).toEqual({ name: 'Ana', language: 'es', currencySymbol: 'S/', today: '2026-10-15' });
  });

  it('reads the language, currency symbol and local date from the user preferences', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-16T03:00:00.000Z'));
    const { ledger, preferences } = await buildLedger();
    await preferences.upsert(USER_ID, { language: 'en', currency: 'EUR', timezone: 'Europe/Madrid' });

    expect(await ledger.profile(USER_ID)).toEqual({ name: 'Ana', language: 'en', currencySymbol: '€', today: '2026-10-16' });
  });

  it('fails when the linked user no longer exists', async () => {
    const { ledger } = await buildLedger();

    await expect(ledger.profile('ghost')).rejects.toBeInstanceOf(WhatsappUserNotFoundError);
  });
});

describe('TransactionWhatsappLedger.categoriesMostUsedFirst', () => {
  it('orders the categories by how often they were used in the last 90 days', async () => {
    const { ledger, groupBy } = await buildLedger();

    expect((await ledger.categoriesMostUsedFirst(USER_ID)).map(({ id }) => id)).toEqual(['transport', 'food', 'newest']);
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ by: ['categoryId'], where: { userId: USER_ID, transactionDate: { gte: expect.any(Date) } } }),
    );
  });
});

describe('TransactionWhatsappLedger.recordReturningFalseWhenRejected', () => {
  const movement = { type: 'expense' as const, amount: 15, categoryId: 'food', description: 'Café', date: '2026-10-14' };

  it('creates the transaction with the movement id and the movement date', async () => {
    const { ledger, createTransaction } = await buildLedger();

    expect(await ledger.recordReturningFalseWhenRejected(USER_ID, 'movement-1', movement)).toBe(true);
    expect(createTransaction.execute).toHaveBeenCalledWith({
      id: 'movement-1',
      userId: USER_ID,
      type: 'expense',
      amount: 15,
      categoryId: 'food',
      description: 'Café',
      transactionDate: new Date('2026-10-14T00:00:00.000Z'),
    });
  });

  it('returns false when the transaction is rejected, and rethrows any other failure', async () => {
    const { ledger, createTransaction } = await buildLedger();

    createTransaction.execute.mockRejectedValueOnce(new CategoryNotOwnedError('food'));
    expect(await ledger.recordReturningFalseWhenRejected(USER_ID, 'movement-1', movement)).toBe(false);

    createTransaction.execute.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(ledger.recordReturningFalseWhenRejected(USER_ID, 'movement-1', movement)).rejects.toThrow('database unavailable');
  });
});

describe('TransactionWhatsappLedger.removeReturningCount', () => {
  it('counts the movements deleted and skips those that no longer exist', async () => {
    const { ledger, deleteTransaction } = await buildLedger();
    deleteTransaction.execute.mockImplementation(async ({ id }) => {
      if (id === 'missing') {
        throw new TransactionNotFoundError(id);
      }
    });

    expect(await ledger.removeReturningCount(USER_ID, ['tx-1', 'missing', 'tx-2'])).toBe(2);
    expect(deleteTransaction.execute).toHaveBeenCalledWith({ id: 'tx-1', userId: USER_ID });
  });

  it('rethrows a deletion failure that is not a missing movement', async () => {
    const { ledger, deleteTransaction } = await buildLedger();
    deleteTransaction.execute.mockRejectedValueOnce(new Error('database unavailable'));

    await expect(ledger.removeReturningCount(USER_ID, ['tx-1'])).rejects.toThrow('database unavailable');
  });
});

describe('TransactionWhatsappLedger.summarize', () => {
  it('summarizes the inclusive period by sending the day after as the exclusive end', async () => {
    const { ledger, summarizeTransactionsByCategory } = await buildLedger();

    expect(await ledger.summarize(USER_ID, { from: '2026-10-01', to: '2026-10-15' })).toEqual({
      count: 2,
      expenseTotal: 30,
      incomeTotal: 0,
      byCategory: { food: { expense: 30, income: 0 } },
    });
    expect(summarizeTransactionsByCategory.execute).toHaveBeenCalledWith({
      userId: USER_ID,
      from: new Date('2026-10-01T00:00:00.000Z'),
      before: new Date('2026-10-16T00:00:00.000Z'),
      transactionIdsToCheck: [],
    });
  });
});
