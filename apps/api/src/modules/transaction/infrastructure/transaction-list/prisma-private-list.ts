import type { Prisma, TransactionList as TransactionListRow } from '@repo/database';

import { isUniqueViolation } from '../../../../shared/infrastructure/prisma/db-errors';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

const PRIVATE_LIST_DEFAULTS = { name: 'Private list', icon: '🔒', color: '#E2E8F0' };
const DEFAULT_CURRENCY = 'PEN';

type TransactionMoveScope = { listId: string; userId?: string; transactionId?: string };

export async function findAccountCurrency(prisma: PrismaService, userId: string): Promise<string> {
  const preference = await prisma.userPreference.findUnique({ where: { userId }, select: { currency: true } });
  return preference?.currency ?? DEFAULT_CURRENCY;
}

export async function ensurePrivateListRow(prisma: PrismaService, userId: string): Promise<TransactionListRow> {
  const existing = await prisma.transactionList.findUnique({ where: { privateOwnerId: userId } });
  if (existing) {
    return existing;
  }

  try {
    return await prisma.transactionList.create({
      data: {
        ...PRIVATE_LIST_DEFAULTS,
        currency: await findAccountCurrency(prisma, userId),
        ownerId: userId,
        privateOwnerId: userId,
        members: { create: { userId, role: 'owner' } },
      },
    });
  } catch (error) {
    const racedCreation = isUniqueViolation(error)
      ? await prisma.transactionList.findUnique({ where: { privateOwnerId: userId } })
      : null;
    if (racedCreation) {
      return racedCreation;
    }
    throw error;
  }
}

export async function ensureAuthorsHavePrivateLists(prisma: PrismaService, scope: TransactionMoveScope): Promise<void> {
  const authors = await prisma.transaction.findMany({
    where: {
      listId: scope.listId,
      ...(scope.userId ? { userId: scope.userId } : {}),
      ...(scope.transactionId ? { id: scope.transactionId } : {}),
    },
    distinct: ['userId'],
    select: { userId: true },
  });
  for (const author of authors) {
    await ensurePrivateListRow(prisma, author.userId);
  }
}

export function moveTransactionsToPrivateLists(tx: Prisma.TransactionClient, scope: TransactionMoveScope): Promise<number> {
  const userId = scope.userId ?? null;
  const transactionId = scope.transactionId ?? null;
  return tx.$executeRaw`
    UPDATE "transaction" AS t
    SET "listId" = l."id", "updatedAt" = NOW()
    FROM "transaction_list" AS l
    WHERE l."privateOwnerId" = t."userId"
      AND t."listId" = ${scope.listId}
      AND l."id" <> ${scope.listId}
      AND (${userId}::text IS NULL OR t."userId" = ${userId})
      AND (${transactionId}::text IS NULL OR t."id" = ${transactionId})`;
}
