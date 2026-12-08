import { Injectable } from '@nestjs/common';

import type { FeedCursor, Transaction } from '../../domain/transaction/transaction';
import type {
  ListMembership,
  NewTransactionList,
  TransactionList,
  TransactionListChanges,
} from '../../domain/transaction-list/transaction-list';
import type {
  TransactionListBreakdown,
  TransactionListEntry,
  TransactionListOverview,
  TransactionListTotals,
} from '../../domain/transaction-list/transaction-list-activity';
import { canContribute } from '../../domain/transaction-list/transaction-list-role.policy';
import { TransactionListRepository } from '../../domain/transaction-list/transaction-list.repository';
import type { TransactionListMember } from '../../domain/transaction-list-member/transaction-list-member';
import { InMemoryTransactionStore } from '../in-memory-transaction.store';

type TypeTotals = { expense: number; income: number; count: number };

function totalsOf(transactions: Transaction[]): TypeTotals {
  const totals: TypeTotals = { expense: 0, income: 0, count: 0 };
  for (const transaction of transactions) {
    totals.count += 1;
    if (transaction.type === 'expense') {
      totals.expense += transaction.amount;
    } else {
      totals.income += transaction.amount;
    }
  }
  return totals;
}

function toListTotals({ expense, income, count }: TypeTotals): TransactionListTotals {
  return { count, expenseTotal: expense, incomeTotal: income };
}

function byFeedOrder(a: Transaction, b: Transaction): number {
  const left: [number, number, string] = [a.transactionDate.getTime(), a.createdAt.getTime(), a.id];
  const right: [number, number, string] = [b.transactionDate.getTime(), b.createdAt.getTime(), b.id];
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] < right[index] ? 1 : -1;
    }
  }
  return 0;
}

function isAfterCursor(transaction: Transaction, after: FeedCursor): boolean {
  const cursorAsTransaction = { ...transaction, transactionDate: after.transactionDate, createdAt: after.createdAt, id: after.id };
  return byFeedOrder(transaction, cursorAsTransaction) > 0;
}

@Injectable()
export class InMemoryTransactionListRepository extends TransactionListRepository {
  constructor(private readonly store = new InMemoryTransactionStore()) {
    super();
  }

  async findPrivateList(userId: string): Promise<TransactionList | null> {
    return this.store.findPrivateList(userId);
  }

  async ensurePrivateList(userId: string): Promise<TransactionList> {
    return this.store.ensurePrivateList(userId);
  }

  async findMembership(listId: string, userId: string): Promise<ListMembership | null> {
    const list = this.store.lists.get(listId);
    const member = this.store.findMember(listId, userId);
    if (!list || !member) {
      return null;
    }

    return {
      role: member.role,
      list: {
        currency: list.currency,
        privateOwnerId: list.privateOwnerId,
        archivedAt: this.store.archivedListIds.has(listId) ? new Date() : null,
      },
    };
  }

  async findById(listId: string): Promise<TransactionList | null> {
    return this.store.lists.get(listId) ?? null;
  }

  async findOwned(listId: string, ownerId: string): Promise<TransactionList | null> {
    const list = this.store.lists.get(listId);
    if (!list || list.ownerId !== ownerId) {
      return null;
    }
    return list;
  }

  async findOwnedIds(ownerId: string): Promise<string[]> {
    return [...this.store.lists.values()].filter((list) => list.ownerId === ownerId).map((list) => list.id);
  }

  async deleteWithTransactions(listId: string): Promise<void> {
    this.deleteListAndItsRows(listId);
  }

  async create(input: NewTransactionList): Promise<TransactionList | 'id_taken'> {
    if (this.store.lists.has(input.id)) {
      return 'id_taken';
    }

    const list: TransactionList = {
      id: input.id,
      ownerId: input.ownerId,
      privateOwnerId: null,
      currency: input.currency,
      name: input.name,
      icon: input.icon,
      color: input.color,
      description: input.description,
    };
    this.store.lists.set(list.id, list);
    this.store.members.push({ listId: list.id, userId: input.ownerId, role: 'owner', joinedAt: new Date() });
    return list;
  }

  async findOverviews(userId: string): Promise<TransactionListOverview[]> {
    const overviews: TransactionListOverview[] = [];
    for (const list of this.store.lists.values()) {
      const member = this.store.findMember(list.id, userId);
      if (!member || this.store.archivedListIds.has(list.id)) {
        continue;
      }
      overviews.push({
        ...list,
        ...toListTotals(totalsOf(this.transactionsIn(list.id))),
        role: member.role,
        memberCount: this.membersOf(list.id).length,
      });
    }
    return overviews.sort((a, b) => Number(b.privateOwnerId !== null) - Number(a.privateOwnerId !== null));
  }

  async findBreakdown(listId: string): Promise<TransactionListBreakdown> {
    const transactions = this.transactionsIn(listId);
    const members = this.membersOf(listId);
    const categoryIds = [...new Set(transactions.map((transaction) => transaction.categoryId))];

    return {
      ...toListTotals(totalsOf(transactions)),
      memberCount: members.length,
      byCategory: categoryIds
        .filter((categoryId) => this.store.categories.has(categoryId))
        .map((categoryId) => {
          const { expense, income } = totalsOf(transactions.filter((transaction) => transaction.categoryId === categoryId));
          return { ...this.store.categoryOf(categoryId), expense, income };
        }),
      members: members.map((member) => ({
        userId: member.userId,
        role: member.role,
        ...this.store.profileOf(member.userId),
        ...totalsOf(transactions.filter((transaction) => transaction.userId === member.userId)),
      })),
    };
  }

  async findEntries(listId: string, after: FeedCursor | null, take: number): Promise<TransactionListEntry[]> {
    const ordered = this.transactionsIn(listId).sort(byFeedOrder);
    const page = after ? ordered.filter((transaction) => isAfterCursor(transaction, after)) : ordered;
    return page.slice(0, take).map((transaction) => ({
      id: transaction.id,
      userId: transaction.userId,
      description: transaction.description,
      amount: transaction.amount,
      type: transaction.type,
      categoryId: transaction.categoryId,
      transactionDate: transaction.transactionDate,
      createdAt: transaction.createdAt,
      category: this.store.categoryOf(transaction.categoryId),
    }));
  }

  async findEntryAuthorId(listId: string, transactionId: string): Promise<string | null> {
    const transaction = this.store.transactions.get(transactionId);
    if (!transaction || transaction.listId !== listId) {
      return null;
    }
    return transaction.userId;
  }

  async countOwnedTransactions(userId: string, transactionIds: string[]): Promise<number> {
    return transactionIds.filter((id) => this.store.transactions.get(id)?.userId === userId).length;
  }

  async updateAsOwner(listId: string, actingOwnerId: string, changes: TransactionListChanges): Promise<'updated' | 'not_owner'> {
    const list = this.sharedListOwnedBy(listId, actingOwnerId);
    if (!list) {
      return 'not_owner';
    }
    this.store.lists.set(listId, { ...list, ...changes });
    return 'updated';
  }

  async deleteAsOwner(listId: string, actingOwnerId: string): Promise<'deleted' | 'not_owner'> {
    if (!this.sharedListOwnedBy(listId, actingOwnerId)) {
      return 'not_owner';
    }
    this.deleteListAndItsRows(listId);
    return 'deleted';
  }

  async assignAsContributor(listId: string, actingUserId: string, transactionIds: string[]): Promise<number | 'not_contributor'> {
    const member = this.store.findMember(listId, actingUserId);
    if (!this.store.lists.has(listId) || !member || !canContribute(member.role)) {
      return 'not_contributor';
    }

    let assigned = 0;
    for (const id of transactionIds) {
      const transaction = this.store.transactions.get(id);
      if (transaction?.userId === actingUserId) {
        this.store.transactions.set(id, { ...transaction, listId, updatedAt: new Date() });
        assigned += 1;
      }
    }
    return assigned;
  }

  async unassignAsMember(listId: string, actingUserId: string, transactionId: string): Promise<'unassigned' | 'not_allowed'> {
    const entry = this.store.transactions.get(transactionId);
    const list = this.store.lists.get(listId);
    if (!entry || entry.listId !== listId || !list || list.privateOwnerId !== null) {
      return 'not_allowed';
    }
    const actorMustOwnTheList = entry.userId !== actingUserId;
    if (!this.store.findMember(listId, actingUserId) || (actorMustOwnTheList && list.ownerId !== actingUserId)) {
      return 'not_allowed';
    }

    await this.store.ensurePrivateList(entry.userId);
    this.store.moveTransactionsToPrivateLists({ listId, transactionId });
    return 'unassigned';
  }

  seedList(list: TransactionList): void {
    this.store.lists.set(list.id, list);
  }

  seedMember(listId: string, userId: string, role: ListMembership['role']): void {
    this.store.members.push({ listId, userId, role, joinedAt: new Date() });
  }

  archive(listId: string): void {
    this.store.archivedListIds.add(listId);
  }

  private transactionsIn(listId: string): Transaction[] {
    return [...this.store.transactions.values()].filter((transaction) => transaction.listId === listId);
  }

  private membersOf(listId: string): TransactionListMember[] {
    return this.store.members
      .filter((member) => member.listId === listId)
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  }

  private sharedListOwnedBy(listId: string, ownerId: string): TransactionList | null {
    const list = this.store.lists.get(listId);
    if (!list || list.ownerId !== ownerId || list.privateOwnerId !== null) {
      return null;
    }
    return list;
  }

  private deleteListAndItsRows(listId: string): void {
    this.store.lists.delete(listId);
    for (const transaction of this.store.transactions.values()) {
      if (transaction.listId === listId) {
        this.store.transactions.delete(transaction.id);
      }
    }
    for (const member of this.membersOf(listId)) {
      this.store.removeMember(listId, member.userId);
    }
  }
}
