import type { ListMembership, NewTransactionList, TransactionList } from './transaction-list';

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
}
