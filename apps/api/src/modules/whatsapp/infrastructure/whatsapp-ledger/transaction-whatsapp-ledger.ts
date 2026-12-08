import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { ListCategoriesUseCase } from '../../../category/index';
import { DeleteTransactionUseCase } from '../../../transaction/application/use-cases/delete-transaction/delete-transaction.use-case';
import { SummarizeTransactionsByCategoryUseCase } from '../../../transaction/application/use-cases/summarize-transactions-by-category/summarize-transactions-by-category.use-case';
import {
  CategoryNotOwnedError,
  InvalidTransactionAmountError,
  TransactionIdTakenError,
  TransactionNotFoundError,
} from '../../../transaction/domain/transaction/transaction.errors';
import { CreateTransactionUseCase } from '../../../transaction/index';
import { GetUserPreferenceUseCase } from '../../../user-preference/application/use-cases/get-user-preference/get-user-preference.use-case';
import { DEFAULT_CURRENCY, DEFAULT_TIMEZONE, type Currency } from '../../../user-preference/domain/user-preference';
import { UserRepository } from '../../../user/domain/user.repository';
import { DEFAULT_CHAT_LANGUAGE, type ChatProfile } from '../../domain/chat-profile';
import {
  WhatsappLedger,
  type LedgerSummary,
  type ReadyMovement,
  type SummaryPeriod,
  type WhatsappCategory,
} from '../../domain/whatsapp-ledger/whatsapp-ledger';

const USAGE_WINDOW_DAYS = 90;
const DAY_MS = 86_400_000;

const CURRENCY_SYMBOLS: Record<Currency, string> = { PEN: 'S/', USD: '$', EUR: '€', COP: '$COP' };

const isoDateIn = (timeZone: string, at: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

const startOfIsoDate = (isoDate: string) => new Date(`${isoDate}T00:00:00.000Z`);

const startOfDayAfter = (isoDate: string) => new Date(startOfIsoDate(isoDate).getTime() + DAY_MS);

const isRejectedMovement = (error: unknown) =>
  error instanceof CategoryNotOwnedError || error instanceof TransactionIdTakenError || error instanceof InvalidTransactionAmountError;

export class WhatsappUserNotFoundError extends Error {
  constructor(userId: string) {
    super(`User ${userId} linked to WhatsApp was not found`);
    this.name = 'WhatsappUserNotFoundError';
  }
}

@Injectable()
export class TransactionWhatsappLedger extends WhatsappLedger {
  constructor(
    private readonly users: UserRepository,
    private readonly getUserPreference: GetUserPreferenceUseCase,
    private readonly listCategories: ListCategoriesUseCase,
    private readonly createTransaction: CreateTransactionUseCase,
    private readonly deleteTransaction: DeleteTransactionUseCase,
    private readonly summarizeTransactionsByCategory: SummarizeTransactionsByCategoryUseCase,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async profile(userId: string): Promise<ChatProfile> {
    const [user, preference] = await Promise.all([this.users.findById(userId), this.getUserPreference.execute({ userId })]);
    if (!user) {
      throw new WhatsappUserNotFoundError(userId);
    }

    return {
      name: user.name.split(' ')[0] || user.name,
      language: preference?.language ?? DEFAULT_CHAT_LANGUAGE,
      currencySymbol: CURRENCY_SYMBOLS[preference?.currency ?? DEFAULT_CURRENCY],
      today: isoDateIn(preference?.timezone ?? DEFAULT_TIMEZONE, new Date()),
    };
  }

  async categoriesMostUsedFirst(userId: string): Promise<WhatsappCategory[]> {
    const usageSince = new Date(Date.now() - USAGE_WINDOW_DAYS * DAY_MS);
    const [categories, usage] = await Promise.all([
      this.listCategories.execute({ userId }),
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { userId, transactionDate: { gte: usageSince } },
        _count: { _all: true },
      }),
    ]);
    const usesByCategoryId = new Map(usage.map((group) => [group.categoryId, group._count._all]));
    return categories
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => (usesByCategoryId.get(b.id) ?? 0) - (usesByCategoryId.get(a.id) ?? 0));
  }

  async recordReturningFalseWhenRejected(userId: string, movementId: string, movement: ReadyMovement): Promise<boolean> {
    try {
      await this.createTransaction.execute({
        id: movementId,
        userId,
        type: movement.type,
        amount: movement.amount,
        categoryId: movement.categoryId,
        description: movement.description,
        transactionDate: startOfIsoDate(movement.date),
      });
      return true;
    } catch (error) {
      if (isRejectedMovement(error)) {
        return false;
      }
      throw error;
    }
  }

  async removeReturningCount(userId: string, movementIds: string[]): Promise<number> {
    const removals = await Promise.all(movementIds.map((movementId) => this.removeOne(userId, movementId)));
    return removals.filter(Boolean).length;
  }

  async summarize(userId: string, { from, to }: SummaryPeriod): Promise<LedgerSummary> {
    const { count, expenseTotal, incomeTotal, byCategory } = await this.summarizeTransactionsByCategory.execute({
      userId,
      from: startOfIsoDate(from),
      before: startOfDayAfter(to),
      transactionIdsToCheck: [],
    });
    return { count, expenseTotal, incomeTotal, byCategory };
  }

  private async removeOne(userId: string, movementId: string): Promise<boolean> {
    try {
      await this.deleteTransaction.execute({ id: movementId, userId });
      return true;
    } catch (error) {
      if (error instanceof TransactionNotFoundError) {
        return false;
      }
      throw error;
    }
  }
}
