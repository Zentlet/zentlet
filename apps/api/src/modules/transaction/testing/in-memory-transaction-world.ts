import type { Transaction } from '../domain/transaction/transaction';
import type { TransactionList, TransactionListRole } from '../domain/transaction-list/transaction-list';
import type { TransactionListInviteRole } from '../domain/transaction-list-invite/transaction-list-invite';
import {
  type TransactionListInviteEmail,
  TransactionListInviteMailer,
} from '../domain/transaction-list-invite/transaction-list-invite-mailer';
import { hashInviteToken } from '../domain/transaction-list-invite/invite-token';
import { RecordingBudgetMonitorAdapter } from '../infrastructure/budget-monitor/recording-budget-monitor.adapter';
import { InMemoryAccountCurrencyAdapter } from '../infrastructure/account-currency/in-memory-account-currency.adapter';
import { InMemoryCategoryOwnershipAdapter } from '../infrastructure/in-memory-category-ownership.adapter';
import { InMemoryTransactionStore } from '../infrastructure/in-memory-transaction.store';
import { InMemoryRecurringSeriesAdapter } from '../infrastructure/recurring-series/in-memory-recurring-series.adapter';
import { InMemoryTransactionListInviteRepository } from '../infrastructure/transaction-list-invite/in-memory-transaction-list-invite.repository';
import { InMemoryTransactionListMemberRepository } from '../infrastructure/transaction-list-member/in-memory-transaction-list-member.repository';
import { InMemoryTransactionListRepository } from '../infrastructure/transaction-list/in-memory-transaction-list.repository';
import { RecordingTransactionListNotifier } from '../infrastructure/transaction-list/recording-transaction-list-notifier';
import { InMemoryTransactionRepository } from '../infrastructure/transaction/in-memory-transaction.repository';

type SeedSharedListInput = {
  ownerId: string;
  id?: string;
  name?: string;
  currency?: string;
  members?: [userId: string, role: Exclude<TransactionListRole, 'owner'>][];
};

type SeedTransactionInput = Partial<Transaction> & { userId: string; listId: string };

type SeedCategoryInput = { id: string; ownerId: string; name?: string; icon?: string; color?: string };

type SeedInviteInput = {
  listId: string;
  token: string;
  role?: TransactionListInviteRole;
  expiresAt?: Date;
  acceptedAt?: Date | null;
  revokedAt?: Date | null;
};

const FAR_FUTURE = new Date('2999-01-01T00:00:00.000Z');

export class RecordingTransactionListInviteMailer extends TransactionListInviteMailer {
  readonly sent: TransactionListInviteEmail[] = [];
  deliverySucceeds = true;

  async send(email: TransactionListInviteEmail): Promise<boolean> {
    this.sent.push(email);
    return this.deliverySucceeds;
  }
}

export class CountingRateLimitService {
  private readonly hitsByKey = new Map<string, number>();

  async hit(key: string, limit: number): Promise<{ allowed: boolean; count: number }> {
    const count = (this.hitsByKey.get(key) ?? 0) + 1;
    this.hitsByKey.set(key, count);
    return { allowed: count <= limit, count };
  }
}

export function buildInMemoryTransactionWorld() {
  const store = new InMemoryTransactionStore();
  const transactions = new InMemoryTransactionRepository(store);
  const lists = new InMemoryTransactionListRepository(store);
  const members = new InMemoryTransactionListMemberRepository(store);
  const invites = new InMemoryTransactionListInviteRepository(members, store);
  const accountCurrency = new InMemoryAccountCurrencyAdapter(store);
  const categoryOwnership = new InMemoryCategoryOwnershipAdapter();
  const inviteMailer = new RecordingTransactionListInviteMailer();
  const recurringSeries = new InMemoryRecurringSeriesAdapter(transactions);
  const budgetMonitor = new RecordingBudgetMonitorAdapter();
  const listNotifier = new RecordingTransactionListNotifier();

  const seedSharedList = (input: SeedSharedListInput): TransactionList => {
    const list: TransactionList = {
      id: input.id ?? crypto.randomUUID(),
      ownerId: input.ownerId,
      privateOwnerId: null,
      currency: input.currency ?? 'PEN',
      name: input.name ?? 'Shared list',
      icon: '👥',
      color: '#D6E8F7',
      description: null,
    };
    lists.seedList(list);
    members.seedMember(list.id, input.ownerId, 'owner', new Date('2026-01-01T00:00:00.000Z'));
    for (const [index, [userId, role]] of (input.members ?? []).entries()) {
      members.seedMember(list.id, userId, role, new Date(Date.UTC(2026, 0, 2 + index)));
    }
    return list;
  };

  const seedTransaction = (input: SeedTransactionInput): Transaction => {
    const createdAt = input.createdAt ?? new Date('2026-01-10T12:00:00.000Z');
    const transaction: Transaction = {
      id: crypto.randomUUID(),
      type: 'expense',
      amount: 10,
      categoryId: 'category-1',
      description: null,
      reference: null,
      transactionDate: new Date('2026-01-10T00:00:00.000Z'),
      recurringTransactionId: null,
      createdAt,
      updatedAt: createdAt,
      ...input,
    };
    store.transactions.set(transaction.id, transaction);
    return transaction;
  };

  const seedCategory = (input: SeedCategoryInput): void => {
    store.categories.set(input.id, {
      id: input.id,
      name: input.name ?? 'Food',
      icon: input.icon ?? '🍔',
      color: input.color ?? '#FDE68A',
    });
    categoryOwnership.seedOwnedCategory(input.id, input.ownerId);
  };

  const seedProfile = (userId: string, name: string, image: string | null = null): void => {
    store.userProfiles.set(userId, { name, image });
  };

  const seedInvite = (input: SeedInviteInput): string => {
    const id = crypto.randomUUID();
    invites.seedInvite({
      id,
      listId: input.listId,
      role: input.role ?? 'editor',
      email: null,
      expiresAt: input.expiresAt ?? FAR_FUTURE,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      acceptedAt: input.acceptedAt ?? null,
      revokedAt: input.revokedAt ?? null,
      tokenHash: hashInviteToken(input.token),
    });
    return id;
  };

  return {
    store,
    transactions,
    lists,
    members,
    invites,
    accountCurrency,
    categoryOwnership,
    inviteMailer,
    recurringSeries,
    budgetMonitor,
    listNotifier,
    seedSharedList,
    seedTransaction,
    seedCategory,
    seedProfile,
    seedInvite,
  };
}

export type InMemoryTransactionWorld = ReturnType<typeof buildInMemoryTransactionWorld>;
