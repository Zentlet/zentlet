import type { TransactionListRole } from '../transaction-list/transaction-list';
import type { TransactionListMember } from './transaction-list-member';

export abstract class TransactionListMemberRepository {
  abstract find(listId: string, userId: string): Promise<TransactionListMember | null>;

  abstract findAll(listId: string): Promise<TransactionListMember[]>;

  abstract create(listId: string, userId: string, role: TransactionListRole): Promise<void>;

  abstract updateRole(listId: string, userId: string, role: TransactionListRole): Promise<void>;

  abstract remove(listId: string, userId: string): Promise<void>;

  /** Transfers only if `fromUserId` still holds ownership at write time — the caller's earlier read can be stale under a race. */
  abstract transferOwnership(listId: string, fromUserId: string, toUserId: string): Promise<'transferred' | 'not_current_owner'>;
}
