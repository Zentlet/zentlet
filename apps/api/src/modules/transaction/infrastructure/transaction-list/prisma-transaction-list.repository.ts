import { Injectable } from '@nestjs/common';
import type { Prisma, TransactionList as TransactionListRow } from '@repo/database';

import { isUniqueViolation } from '../../../../shared/infrastructure/prisma/db-errors';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type { FeedCursor, TransactionType } from '../../domain/transaction/transaction';
import type {
  ListMembership,
  NewTransactionList,
  TransactionList,
  TransactionListChanges,
} from '../../domain/transaction-list/transaction-list';
import type {
  TransactionListBreakdown,
  TransactionListCategoryTotal,
  TransactionListEntry,
  TransactionListMemberTotal,
  TransactionListOverview,
  TransactionListTotals,
} from '../../domain/transaction-list/transaction-list-activity';
import { TransactionListRepository } from '../../domain/transaction-list/transaction-list.repository';
import { ensureAuthorsHavePrivateLists, ensurePrivateListRow, moveTransactionsToPrivateLists } from './prisma-private-list';

const CATEGORY_SUMMARY = { id: true, name: true, icon: true, color: true } as const;
const FEED_ORDER: Prisma.TransactionOrderByWithRelationInput[] = [
  { transactionDate: 'desc' },
  { createdAt: 'desc' },
  { id: 'desc' },
];
const CONTRIBUTOR_ROLES: ListMembership['role'][] = ['owner', 'editor'];

type TypeTotals = { expense: number; income: number; count: number };

type TotalsGroup = {
  type: string;
  _sum: { amount: Prisma.Decimal | null };
  _count: { _all: number };
};

const EMPTY_TOTALS: TypeTotals = { expense: 0, income: 0, count: 0 };

function toDomain(row: TransactionListRow): TransactionList {
  return {
    id: row.id,
    ownerId: row.ownerId,
    privateOwnerId: row.privateOwnerId,
    currency: row.currency,
    name: row.name,
    icon: row.icon,
    color: row.color,
    description: row.description,
  };
}

function totalsBy<Key extends string>(groups: (TotalsGroup & Record<Key, string | null>)[], key: Key): Map<string, TypeTotals> {
  const totals = new Map<string, TypeTotals>();
  for (const group of groups) {
    const groupId = group[key];
    if (!groupId) {
      continue;
    }
    const current = totals.get(groupId) ?? { ...EMPTY_TOTALS };
    const amount = Number(group._sum.amount ?? 0);
    current.count += group._count._all;
    if (group.type === 'expense') {
      current.expense += amount;
    } else {
      current.income += amount;
    }
    totals.set(groupId, current);
  }
  return totals;
}

function toListTotals({ expense, income, count }: TypeTotals): TransactionListTotals {
  return { count, expenseTotal: expense, incomeTotal: income };
}

function sumTotals(totals: Iterable<TypeTotals>): TypeTotals {
  const sum = { ...EMPTY_TOTALS };
  for (const { expense, income, count } of totals) {
    sum.expense += expense;
    sum.income += income;
    sum.count += count;
  }
  return sum;
}

function privateListFirst(a: TransactionListOverview, b: TransactionListOverview): number {
  return Number(b.privateOwnerId !== null) - Number(a.privateOwnerId !== null);
}

function toAfterCursorWhere(after: FeedCursor): Prisma.TransactionWhereInput {
  return {
    OR: [
      { transactionDate: { lt: after.transactionDate } },
      { transactionDate: after.transactionDate, createdAt: { lt: after.createdAt } },
      { transactionDate: after.transactionDate, createdAt: after.createdAt, id: { lt: after.id } },
    ],
  };
}

@Injectable()
export class PrismaTransactionListRepository extends TransactionListRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findPrivateList(userId: string): Promise<TransactionList | null> {
    const row = await this.prisma.transactionList.findUnique({ where: { privateOwnerId: userId } });
    return row ? toDomain(row) : null;
  }

  async ensurePrivateList(userId: string): Promise<TransactionList> {
    return toDomain(await ensurePrivateListRow(this.prisma, userId));
  }

  async findMembership(listId: string, userId: string): Promise<ListMembership | null> {
    const membership = await this.prisma.transactionListMember.findUnique({
      where: { listId_userId: { listId, userId } },
      select: {
        role: true,
        list: { select: { currency: true, privateOwnerId: true, archivedAt: true } },
      },
    });
    if (!membership) {
      return null;
    }

    return {
      role: membership.role,
      list: membership.list,
    };
  }

  async findById(listId: string): Promise<TransactionList | null> {
    const row = await this.prisma.transactionList.findUnique({ where: { id: listId } });
    return row ? toDomain(row) : null;
  }

  async findOwned(listId: string, ownerId: string): Promise<TransactionList | null> {
    const row = await this.prisma.transactionList.findFirst({ where: { id: listId, ownerId } });
    return row ? toDomain(row) : null;
  }

  async findOwnedIds(ownerId: string): Promise<string[]> {
    const rows = await this.prisma.transactionList.findMany({ where: { ownerId }, select: { id: true } });
    return rows.map((row) => row.id);
  }

  async deleteWithTransactions(listId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.transaction.deleteMany({ where: { listId } }),
      this.prisma.transactionList.deleteMany({ where: { id: listId } }),
    ]);
  }

  async create(list: NewTransactionList): Promise<TransactionList | 'id_taken'> {
    try {
      const created = await this.prisma.transactionList.create({
        data: {
          id: list.id,
          name: list.name,
          icon: list.icon,
          color: list.color,
          description: list.description,
          currency: list.currency,
          ownerId: list.ownerId,
          members: { create: { userId: list.ownerId, role: 'owner' } },
        },
      });
      return toDomain(created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'id_taken';
      }
      throw error;
    }
  }

  async findOverviews(userId: string): Promise<TransactionListOverview[]> {
    const memberships = await this.prisma.transactionListMember.findMany({
      where: { userId, list: { archivedAt: null } },
      include: { list: { include: { _count: { select: { members: true } } } } },
      orderBy: { list: { createdAt: 'asc' } },
    });
    if (memberships.length === 0) {
      return [];
    }

    const groups = await this.prisma.transaction.groupBy({
      by: ['listId', 'type'],
      where: { listId: { in: memberships.map((membership) => membership.listId) } },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const totalsByList = totalsBy(groups, 'listId');

    const overviews: TransactionListOverview[] = memberships.map(({ list, role }) => ({
      ...toDomain(list),
      ...toListTotals(totalsByList.get(list.id) ?? EMPTY_TOTALS),
      role,
      memberCount: list._count.members,
    }));
    return overviews.sort(privateListFirst);
  }

  async findBreakdown(listId: string): Promise<TransactionListBreakdown> {
    const [byCategoryGroups, byUserGroups, members] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['categoryId', 'type'],
        where: { listId },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['userId', 'type'],
        where: { listId },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.transactionListMember.findMany({
        where: { listId },
        include: { user: { select: { name: true, image: true } } },
        orderBy: { joinedAt: 'asc' },
      }),
    ]);

    const totalsByCategory = totalsBy(byCategoryGroups, 'categoryId');
    const totalsByUser = totalsBy(byUserGroups, 'userId');
    const categories = await this.prisma.category.findMany({
      where: { id: { in: [...totalsByCategory.keys()] } },
      select: CATEGORY_SUMMARY,
    });

    const byCategory: TransactionListCategoryTotal[] = categories.map((category) => {
      const { expense, income } = totalsByCategory.get(category.id) ?? EMPTY_TOTALS;
      return { ...category, expense, income };
    });
    const memberTotals: TransactionListMemberTotal[] = members.map(({ userId, role, user }) => ({
      userId,
      role,
      name: user.name,
      image: user.image,
      ...(totalsByUser.get(userId) ?? EMPTY_TOTALS),
    }));

    return {
      ...toListTotals(sumTotals(totalsByUser.values())),
      memberCount: members.length,
      byCategory,
      members: memberTotals,
    };
  }

  async findEntries(listId: string, after: FeedCursor | null, take: number): Promise<TransactionListEntry[]> {
    const inList: Prisma.TransactionWhereInput = { listId };
    const rows = await this.prisma.transaction.findMany({
      where: after ? { AND: [inList, toAfterCursorWhere(after)] } : inList,
      orderBy: FEED_ORDER,
      take,
      include: { category: { select: CATEGORY_SUMMARY } },
    });
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      description: row.description,
      amount: Number(row.amount),
      type: row.type as TransactionType,
      categoryId: row.categoryId,
      transactionDate: row.transactionDate,
      createdAt: row.createdAt,
      category: row.category,
    }));
  }

  async findEntryAuthorId(listId: string, transactionId: string): Promise<string | null> {
    const row = await this.prisma.transaction.findFirst({ where: { id: transactionId, listId }, select: { userId: true } });
    return row?.userId ?? null;
  }

  countOwnedTransactions(userId: string, transactionIds: string[]): Promise<number> {
    return this.prisma.transaction.count({ where: { userId, id: { in: transactionIds } } });
  }

  async updateAsOwner(listId: string, actingOwnerId: string, changes: TransactionListChanges): Promise<'updated' | 'not_owner'> {
    const { count } = await this.prisma.transactionList.updateMany({
      where: { id: listId, ownerId: actingOwnerId, privateOwnerId: null },
      data: { ...changes, updatedAt: new Date() },
    });
    return count === 0 ? 'not_owner' : 'updated';
  }

  async deleteAsOwner(listId: string, actingOwnerId: string): Promise<'deleted' | 'not_owner'> {
    return this.prisma.$transaction(async (tx) => {
      const { count: ownedCount } = await tx.transactionList.updateMany({
        where: { id: listId, ownerId: actingOwnerId, privateOwnerId: null },
        data: { ownerId: actingOwnerId },
      });
      if (ownedCount === 0) {
        return 'not_owner';
      }

      await tx.transaction.deleteMany({ where: { listId } });
      await tx.transactionList.deleteMany({ where: { id: listId } });
      return 'deleted';
    });
  }

  async assignAsContributor(listId: string, actingUserId: string, transactionIds: string[]): Promise<number | 'not_contributor'> {
    return this.prisma.$transaction(async (tx) => {
      const { count: contributorListCount } = await tx.transactionList.updateMany({
        where: { id: listId, members: { some: { userId: actingUserId, role: { in: CONTRIBUTOR_ROLES } } } },
        data: { updatedAt: new Date() },
      });
      if (contributorListCount === 0) {
        return 'not_contributor';
      }

      const { count } = await tx.transaction.updateMany({
        where: { userId: actingUserId, id: { in: transactionIds } },
        data: { listId },
      });
      return count;
    });
  }

  async unassignAsMember(listId: string, actingUserId: string, transactionId: string): Promise<'unassigned' | 'not_allowed'> {
    await ensureAuthorsHavePrivateLists(this.prisma, { listId, transactionId });

    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.transaction.findFirst({ where: { id: transactionId, listId }, select: { userId: true } });
      if (!entry) {
        return 'not_allowed';
      }

      const actorMustOwnTheList = entry.userId !== actingUserId;
      const { count: allowedListCount } = await tx.transactionList.updateMany({
        where: {
          id: listId,
          privateOwnerId: null,
          members: { some: { userId: actingUserId } },
          ...(actorMustOwnTheList ? { ownerId: actingUserId } : {}),
        },
        data: { updatedAt: new Date() },
      });
      if (allowedListCount === 0) {
        return 'not_allowed';
      }

      await moveTransactionsToPrivateLists(tx, { listId, transactionId });
      return 'unassigned';
    });
  }
}
