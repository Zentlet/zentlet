import type { FeedCursor } from '../transaction/transaction';
import type { ListMembership, NewTransactionList, TransactionList, TransactionListChanges } from './transaction-list';
import type { TransactionListBreakdown, TransactionListEntry, TransactionListOverview } from './transaction-list-activity';

export abstract class TransactionListRepository {
  abstract findPrivateList(userId: string): Promise<TransactionList | null>;

  /** Create-if-absent: must survive a concurrent double-create for the same `userId`. */
  abstract ensurePrivateList(userId: string): Promise<TransactionList>;

  abstract findMembership(listId: string, userId: string): Promise<ListMembership | null>;

  abstract findById(listId: string): Promise<TransactionList | null>;

  abstract findOwned(listId: string, ownerId: string): Promise<TransactionList | null>;

  abstract findOwnedIds(ownerId: string): Promise<string[]>;

  abstract deleteWithTransactions(listId: string): Promise<void>;

  abstract create(list: NewTransactionList): Promise<TransactionList | 'id_taken'>;

  abstract findOverviews(userId: string): Promise<TransactionListOverview[]>;

  abstract findBreakdown(listId: string): Promise<TransactionListBreakdown>;

  abstract findEntries(listId: string, after: FeedCursor | null, take: number): Promise<TransactionListEntry[]>;

  abstract findEntryAuthorId(listId: string, transactionId: string): Promise<string | null>;

  abstract countOwnedTransactions(userId: string, transactionIds: string[]): Promise<number>;

  abstract updateAsOwner(listId: string, actingOwnerId: string, changes: TransactionListChanges): Promise<'updated' | 'not_owner'>;

  abstract deleteAsOwner(listId: string, actingOwnerId: string): Promise<'deleted' | 'not_owner'>;

  abstract assignAsContributor(listId: string, actingUserId: string, transactionIds: string[]): Promise<number | 'not_contributor'>;

  abstract unassignAsMember(listId: string, actingUserId: string, transactionId: string): Promise<'unassigned' | 'not_allowed'>;
}
