import type {
  NewTransactionListInvite,
  StoredTransactionListInvite,
  TransactionListInvite,
  TransactionListInvitePreview,
} from './transaction-list-invite';

export abstract class TransactionListInviteRepository {
  abstract create(invite: NewTransactionListInvite): Promise<TransactionListInvite>;

  abstract findByTokenHash(tokenHash: string): Promise<StoredTransactionListInvite | null>;

  abstract findPreviewByTokenHash(tokenHash: string): Promise<TransactionListInvitePreview | null>;

  abstract findActive(listId: string, now: Date): Promise<TransactionListInvite[]>;

  abstract revoke(listId: string, inviteId: string, now: Date): Promise<'revoked' | 'not_revocable'>;

  /** Revokes only if `actingOwnerId` still holds ownership at write time — the caller's earlier read can be stale under a race. */
  abstract revokeAsOwner(listId: string, actingOwnerId: string, inviteId: string, now: Date): Promise<'revoked' | 'not_revocable' | 'not_owner'>;

  /** Marks the invite accepted and creates the membership row — one atomic step, mirroring the single DB transaction this spans in production. */
  abstract accept(inviteId: string, userId: string, now: Date): Promise<'accepted' | 'not_usable'>;
}
