import type { Transaction } from '../domain/transaction/transaction';
import type { TransactionList } from '../domain/transaction-list/transaction-list';
import type { TransactionListEntryCategory } from '../domain/transaction-list/transaction-list-activity';
import type { TransactionListMember } from '../domain/transaction-list-member/transaction-list-member';

const PRIVATE_LIST_DEFAULTS = { name: 'Private list', icon: '🔒', color: '#E2E8F0' };
const DEFAULT_CURRENCY = 'PEN';

type UserProfile = { name: string; image: string | null };

type TransactionMoveScope = { listId: string; userId?: string; transactionId?: string };

export class InMemoryTransactionStore {
  readonly transactions = new Map<string, Transaction>();
  readonly lists = new Map<string, TransactionList>();
  readonly members: TransactionListMember[] = [];
  readonly archivedListIds = new Set<string>();
  readonly categories = new Map<string, TransactionListEntryCategory>();
  readonly userProfiles = new Map<string, UserProfile>();
  readonly accountCurrencies = new Map<string, string>();
  private readonly privateListCreationsInFlight = new Map<string, Promise<TransactionList>>();

  findMember(listId: string, userId: string): TransactionListMember | null {
    return this.members.find((member) => member.listId === listId && member.userId === userId) ?? null;
  }

  findPrivateList(userId: string): TransactionList | null {
    return [...this.lists.values()].find((list) => list.privateOwnerId === userId) ?? null;
  }

  accountCurrencyOf(userId: string): string {
    return this.accountCurrencies.get(userId) ?? DEFAULT_CURRENCY;
  }

  profileOf(userId: string): UserProfile {
    return this.userProfiles.get(userId) ?? { name: '', image: null };
  }

  categoryOf(categoryId: string): TransactionListEntryCategory {
    return this.categories.get(categoryId) ?? { id: categoryId, name: '', icon: '', color: '' };
  }

  async ensurePrivateList(userId: string): Promise<TransactionList> {
    const existing = this.findPrivateList(userId);
    if (existing) {
      return existing;
    }

    const inFlight = this.privateListCreationsInFlight.get(userId);
    if (inFlight) {
      return inFlight;
    }

    const creation = this.createPrivateList(userId).finally(() => this.privateListCreationsInFlight.delete(userId));
    this.privateListCreationsInFlight.set(userId, creation);
    return creation;
  }

  moveTransactionsToPrivateLists(scope: TransactionMoveScope): void {
    for (const transaction of this.transactions.values()) {
      const isInScope =
        transaction.listId === scope.listId &&
        (scope.userId === undefined || transaction.userId === scope.userId) &&
        (scope.transactionId === undefined || transaction.id === scope.transactionId);
      const privateList = isInScope ? this.findPrivateList(transaction.userId) : null;
      if (privateList && privateList.id !== scope.listId) {
        this.transactions.set(transaction.id, { ...transaction, listId: privateList.id, updatedAt: new Date() });
      }
    }
  }

  removeMember(listId: string, userId: string): void {
    const index = this.members.findIndex((member) => member.listId === listId && member.userId === userId);
    if (index !== -1) {
      this.members.splice(index, 1);
    }
  }

  private async createPrivateList(userId: string): Promise<TransactionList> {
    const list: TransactionList = {
      id: crypto.randomUUID(),
      ownerId: userId,
      privateOwnerId: userId,
      currency: this.accountCurrencyOf(userId),
      description: null,
      ...PRIVATE_LIST_DEFAULTS,
    };
    this.lists.set(list.id, list);
    this.members.push({ listId: list.id, userId, role: 'owner', joinedAt: new Date() });
    return list;
  }
}
