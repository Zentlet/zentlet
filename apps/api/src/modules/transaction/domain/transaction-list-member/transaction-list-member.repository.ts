import type { TransactionListRole } from '../transaction-list/transaction-list';
import type { TransactionListMember } from './transaction-list-member';

export abstract class TransactionListMemberRepository {
  abstract find(listId: string, userId: string): Promise<TransactionListMember | null>;

  abstract findAll(listId: string): Promise<TransactionListMember[]>;

  abstract findName(userId: string): Promise<string>;

  abstract create(listId: string, userId: string, role: TransactionListRole): Promise<void>;

  /** Applies only if `actingOwnerId` still holds ownership at write time — the caller's earlier read can be stale under a race. */
  abstract updateRole(listId: string, actingOwnerId: string, memberId: string, role: TransactionListRole): Promise<'updated' | 'not_owner'>;

  abstract remove(listId: string, userId: string): Promise<void>;

  /** Removes only if `actingOwnerId` still holds ownership at write time — the caller's earlier read can be stale under a race. */
  abstract removeAsOwner(listId: string, actingOwnerId: string, memberId: string): Promise<'removed' | 'not_owner'>;

  /** Transfers only if `fromUserId` still holds ownership at write time — the caller's earlier read can be stale under a race. */
  abstract transferOwnership(listId: string, fromUserId: string, toUserId: string): Promise<'transferred' | 'not_current_owner'>;
}
