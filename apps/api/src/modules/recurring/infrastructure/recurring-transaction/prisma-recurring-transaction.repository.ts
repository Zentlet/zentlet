import { Injectable } from '@nestjs/common';
import type { RecurringTransaction as RecurringTransactionRow } from '@repo/database';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type {
  OccurrenceDraft,
  RecurringTransaction,
  StartSeriesDraft,
  StartSeriesResult,
} from '../../domain/recurring-transaction/recurring-transaction';
import { RecurringTransactionRepository } from '../../domain/recurring-transaction/recurring-transaction.repository';

function toDomain(row: RecurringTransactionRow): RecurringTransaction {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type as RecurringTransaction['type'],
    amount: Number(row.amount),
    description: row.description,
    categoryId: row.categoryId,
    frequency: row.frequency,
    anchorDate: row.anchorDate,
    nextDueDate: row.nextDueDate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class PrismaRecurringTransactionRepository extends RecurringTransactionRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async startSeries(draft: StartSeriesDraft): Promise<StartSeriesResult> {
    const [recurringRow, transactionRow] = await this.prisma.$transaction([
      this.prisma.recurringTransaction.create({
        data: {
          id: draft.id,
          type: draft.type,
          amount: draft.amount,
          description: draft.description,
          categoryId: draft.categoryId,
          frequency: draft.frequency,
          anchorDate: draft.anchorDate,
          nextDueDate: draft.nextDueDate,
          userId: draft.userId,
          createdAt: draft.createdAt,
          updatedAt: draft.updatedAt,
        },
      }),
      this.prisma.transaction.create({
        data: {
          id: draft.firstTransaction.id,
          type: draft.type,
          amount: draft.amount,
          description: draft.description,
          reference: draft.firstTransaction.reference,
          categoryId: draft.categoryId,
          transactionDate: draft.anchorDate,
          recurringTransactionId: draft.id,
          listId: draft.firstTransaction.listId,
          userId: draft.userId,
          createdAt: draft.createdAt,
          updatedAt: draft.updatedAt,
        },
      }),
    ]);

    return {
      recurringTransaction: toDomain(recurringRow),
      transactionId: transactionRow.id,
    };
  }

  async findOwned(id: string, userId: string): Promise<RecurringTransaction | null> {
    const row = await this.prisma.recurringTransaction.findFirst({ where: { id, userId } });
    return row ? toDomain(row) : null;
  }

  async findDueBy(date: Date): Promise<RecurringTransaction[]> {
    const rows = await this.prisma.recurringTransaction.findMany({ where: { nextDueDate: { lte: date } } });
    return rows.map(toDomain);
  }

  async recordOccurrences(id: string, occurrences: OccurrenceDraft[], previousNextDueDate: Date, nextDueDate: Date): Promise<number> {
    const [{ count: createdCount }] = await this.prisma.$transaction([
      this.prisma.transaction.createMany({
        data: occurrences.map((occurrence) => ({
          id: crypto.randomUUID(),
          userId: occurrence.userId,
          type: occurrence.type,
          amount: occurrence.amount,
          description: occurrence.description,
          categoryId: occurrence.categoryId,
          transactionDate: occurrence.transactionDate,
          recurringTransactionId: occurrence.recurringTransactionId,
          listId: occurrence.listId,
        })),
        skipDuplicates: true,
      }),
      this.prisma.recurringTransaction.updateMany({ where: { id, nextDueDate: previousNextDueDate }, data: { nextDueDate } }),
    ]);
    return createdCount;
  }

  async deleteOwned(id: string, userId: string): Promise<boolean> {
    const { count } = await this.prisma.recurringTransaction.deleteMany({ where: { id, userId } });
    return count > 0;
  }
}
