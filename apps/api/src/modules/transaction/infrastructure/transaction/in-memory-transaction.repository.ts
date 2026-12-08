import { Injectable } from '@nestjs/common';

import type {
  FeedCursor,
  Transaction,
  TransactionFeedFilters,
  TransactionFilters,
  TransactionPatch,
  TransactionSummary,
  TransactionSummaryFilters,
} from '../../domain/transaction/transaction';
import { TransactionRepository } from '../../domain/transaction/transaction.repository';
import { InMemoryTransactionStore } from '../in-memory-transaction.store';

function matchesFilters(transaction: Transaction, filters: TransactionFilters): boolean {
  if (transaction.userId !== filters.userId) {
    return false;
  }
  if (filters.type && transaction.type !== filters.type) {
    return false;
  }
  if (filters.categoryId && transaction.categoryId !== filters.categoryId) {
    return false;
  }
  if (filters.listId && transaction.listId !== filters.listId) {
    return false;
  }
  if (filters.from && transaction.transactionDate.getTime() < filters.from.getTime()) {
    return false;
  }
  if (filters.to && transaction.transactionDate.getTime() > filters.to.getTime()) {
    return false;
  }
  return true;
}

function isWithinSummaryFilters(transaction: Transaction, filters: TransactionSummaryFilters): boolean {
  if (transaction.userId !== filters.userId) {
    return false;
  }
  if (filters.listId && transaction.listId !== filters.listId) {
    return false;
  }
  if (filters.from && transaction.transactionDate.getTime() < filters.from.getTime()) {
    return false;
  }
  if (filters.before && transaction.transactionDate.getTime() >= filters.before.getTime()) {
    return false;
  }
  return true;
}

function containsIgnoringCase(text: string | null, search: string): boolean {
  return text !== null && text.toLowerCase().includes(search.toLowerCase());
}

function toCursorTuple(value: FeedCursor): [number, number, string] {
  return [value.transactionDate.getTime(), value.createdAt.getTime(), value.id];
}

/** Matches `ORDER BY transactionDate desc, createdAt desc, id desc`: positive when `a` sorts after `b`. */
function compareDesc(a: Transaction, b: FeedCursor): number {
  const left = toCursorTuple({ transactionDate: a.transactionDate, createdAt: a.createdAt, id: a.id });
  const right = toCursorTuple(b);
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] === right[index]) {
      continue;
    }
    return left[index] < right[index] ? 1 : -1;
  }
  return 0;
}

function isAfterCursor(transaction: Transaction, after: FeedCursor): boolean {
  return compareDesc(transaction, after) > 0;
}

@Injectable()
export class InMemoryTransactionRepository extends TransactionRepository {
  constructor(private readonly store = new InMemoryTransactionStore()) {
    super();
  }

  async create(transaction: Transaction): Promise<Transaction | 'id_taken'> {
    if (this.store.transactions.has(transaction.id)) {
      return 'id_taken';
    }
    this.store.transactions.set(transaction.id, transaction);
    return transaction;
  }

  async update(id: string, userId: string, patch: TransactionPatch): Promise<Transaction | null> {
    const existing = await this.findOwned(id, userId);
    if (!existing) {
      return null;
    }

    const updated: Transaction = { ...existing, ...patch, updatedAt: new Date() };
    this.store.transactions.set(id, updated);
    return updated;
  }

  async delete(id: string, userId: string): Promise<boolean> {
    const existing = await this.findOwned(id, userId);
    if (!existing) {
      return false;
    }
    this.store.transactions.delete(id);
    return true;
  }

  async findById(id: string): Promise<Transaction | null> {
    return this.store.transactions.get(id) ?? null;
  }

  async findOwned(id: string, userId: string): Promise<Transaction | null> {
    const transaction = this.store.transactions.get(id);
    if (!transaction || transaction.userId !== userId) {
      return null;
    }
    return transaction;
  }

  async findFeed(filters: TransactionFeedFilters, after: FeedCursor | null, take: number): Promise<Transaction[]> {
    const matching = [...this.store.transactions.values()]
      .filter((transaction) => this.matchesFeedFilters(transaction, filters))
      .sort((a, b) => compareDesc(a, b));

    const page = after ? matching.filter((transaction) => isAfterCursor(transaction, after)) : matching;
    return page.slice(0, take);
  }

  async summarize(filters: TransactionFilters): Promise<{ total: number }> {
    const total = [...this.store.transactions.values()]
      .filter((transaction) => matchesFilters(transaction, filters))
      .reduce((sum, transaction) => sum + transaction.amount, 0);
    return { total };
  }

  async summarizeByCategory(filters: TransactionSummaryFilters): Promise<TransactionSummary> {
    const summary: TransactionSummary = { count: 0, expenseTotal: 0, incomeTotal: 0, byCategory: {} };
    for (const transaction of this.store.transactions.values()) {
      if (!isWithinSummaryFilters(transaction, filters)) {
        continue;
      }
      const categoryTotals = summary.byCategory[transaction.categoryId] ?? { expense: 0, income: 0 };
      summary.byCategory[transaction.categoryId] = categoryTotals;
      summary.count += 1;
      if (transaction.type === 'expense') {
        summary.expenseTotal += transaction.amount;
        categoryTotals.expense += transaction.amount;
      } else {
        summary.incomeTotal += transaction.amount;
        categoryTotals.income += transaction.amount;
      }
    }
    return summary;
  }

  async findExistingIds(userId: string, ids: string[]): Promise<string[]> {
    return ids.filter((id) => this.store.transactions.get(id)?.userId === userId);
  }

  private matchesFeedFilters(transaction: Transaction, filters: TransactionFeedFilters): boolean {
    if (!isWithinSummaryFilters(transaction, filters)) {
      return false;
    }
    if (filters.type && transaction.type !== filters.type) {
      return false;
    }
    if (filters.categoryId && transaction.categoryId !== filters.categoryId) {
      return false;
    }
    if (!filters.search) {
      return true;
    }
    const categoryName = this.store.categoryOf(transaction.categoryId).name;
    return containsIgnoringCase(transaction.description, filters.search) || containsIgnoringCase(categoryName, filters.search);
  }
}
