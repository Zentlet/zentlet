import { Injectable } from '@nestjs/common';
import type { Prisma } from '@repo/database';

import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { AccountExportData } from '../domain/account-export';
import { AccountExportRepository } from '../domain/account-export.repository';

const NEWEST_TRANSACTIONS_FIRST = [
  { transactionDate: 'desc' },
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.TransactionOrderByWithRelationInput[];

@Injectable()
export class PrismaAccountExportRepository extends AccountExportRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findByUserId(userId: string): Promise<AccountExportData> {
    const [transactionRows, categoryRows] = await Promise.all([
      this.prisma.transaction.findMany({
        where: { userId },
        orderBy: NEWEST_TRANSACTIONS_FIRST,
        select: {
          transactionDate: true,
          type: true,
          amount: true,
          description: true,
          reference: true,
          category: { select: { name: true } },
        },
      }),
      this.prisma.category.findMany({
        where: { userId },
        orderBy: { name: 'asc' },
        select: {
          name: true,
          icon: true,
          color: true,
          description: true,
          createdAt: true,
          _count: { select: { transactions: true } },
          budgets: {
            where: { list: { privateOwnerId: userId } },
            take: 1,
            select: {
              kind: true,
              periodUnit: true,
              periodCount: true,
              limits: { orderBy: { effectiveFrom: 'desc' }, take: 1, select: { amount: true } },
            },
          },
        },
      }),
    ]);

    return {
      transactions: transactionRows.map((row) => ({
        transactionDate: row.transactionDate,
        type: row.type,
        amount: row.amount.toNumber(),
        description: row.description,
        reference: row.reference,
        categoryName: row.category.name,
      })),
      categories: categoryRows.map((row) => {
        const privateListBudget = row.budgets[0] ?? null;
        return {
          name: row.name,
          icon: row.icon,
          color: row.color,
          description: row.description,
          createdAt: row.createdAt,
          transactionCount: row._count.transactions,
          privateListBudget: privateListBudget
            ? {
                kind: privateListBudget.kind,
                periodUnit: privateListBudget.periodUnit,
                periodCount: privateListBudget.periodCount,
                latestLimitAmount: privateListBudget.limits[0]?.amount.toNumber() ?? null,
              }
            : null,
        };
      }),
    };
  }
}
