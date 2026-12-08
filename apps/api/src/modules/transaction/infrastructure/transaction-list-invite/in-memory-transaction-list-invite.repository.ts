import { Injectable } from '@nestjs/common';

import type { TransactionListMemberRepository } from '../../domain/transaction-list-member/transaction-list-member.repository';
import type {
  NewTransactionListInvite,
  StoredTransactionListInvite,
  TransactionListInvite,
  TransactionListInvitePreview,
} from '../../domain/transaction-list-invite/transaction-list-invite';
import { TransactionListInviteRepository } from '../../domain/transaction-list-invite/transaction-list-invite.repository';
import { isInviteUsable } from '../../domain/transaction-list-invite/transaction-list-invite.policy';
import { InMemoryTransactionStore } from '../in-memory-transaction.store';

type StoredRow = StoredTransactionListInvite & { tokenHash: string };

@Injectable()
export class InMemoryTransactionListInviteRepository extends TransactionListInviteRepository {
  private readonly invites = new Map<string, StoredRow>();

  // Takes the member repository directly so accepting an invite creates the
  // membership in the same step, mirroring the single DB transaction Prisma's
  // `accept()` runs across both tables in production.
  constructor(
    private readonly memberRepository: TransactionListMemberRepository,
    private readonly store = new InMemoryTransactionStore(),
  ) {
    super();
  }

  async create(invite: NewTransactionListInvite): Promise<TransactionListInvite> {
    const stored: StoredRow = {
      id: invite.id,
      listId: invite.listId,
      role: invite.role,
      email: invite.email,
      expiresAt: invite.expiresAt,
      createdAt: new Date(),
      acceptedAt: null,
      revokedAt: null,
      tokenHash: invite.tokenHash,
    };
    this.invites.set(stored.id, stored);
    return toPublic(stored);
  }

  async findByTokenHash(tokenHash: string): Promise<StoredTransactionListInvite | null> {
    const row = [...this.invites.values()].find((invite) => invite.tokenHash === tokenHash);
    if (!row) {
      return null;
    }

    const { tokenHash: _tokenHash, ...stored } = row;
    return stored;
  }

  async findPreviewByTokenHash(tokenHash: string): Promise<TransactionListInvitePreview | null> {
    const invite = await this.findByTokenHash(tokenHash);
    const list = invite ? this.store.lists.get(invite.listId) : undefined;
    if (!invite || !list) {
      return null;
    }

    return {
      ...invite,
      list: {
        id: list.id,
        name: list.name,
        icon: list.icon,
        color: list.color,
        currency: list.currency,
        ownerName: this.store.profileOf(list.ownerId).name,
        memberCount: this.store.members.filter((member) => member.listId === list.id).length,
      },
    };
  }

  async findActive(listId: string, now: Date): Promise<TransactionListInvite[]> {
    return [...this.invites.values()]
      .filter((invite) => invite.listId === listId && isInviteUsable(invite, now))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(toPublic);
  }

  async revoke(listId: string, inviteId: string, now: Date): Promise<'revoked' | 'not_revocable'> {
    const row = this.invites.get(inviteId);
    if (!row || row.listId !== listId || row.acceptedAt !== null || row.revokedAt !== null) {
      return 'not_revocable';
    }

    row.revokedAt = now;
    return 'revoked';
  }

  async revokeAsOwner(listId: string, actingOwnerId: string, inviteId: string, now: Date): Promise<'revoked' | 'not_revocable' | 'not_owner'> {
    const owner = await this.memberRepository.find(listId, actingOwnerId);
    if (!owner || owner.role !== 'owner') {
      return 'not_owner';
    }
    return this.revoke(listId, inviteId, now);
  }

  async accept(inviteId: string, userId: string, now: Date): Promise<'accepted' | 'not_usable'> {
    const row = this.invites.get(inviteId);
    if (!row || !isInviteUsable(row, now)) {
      return 'not_usable';
    }

    row.acceptedAt = now;
    await this.memberRepository.create(row.listId, userId, row.role);
    return 'accepted';
  }

  // Test helper — not part of the port, only used to set up fixtures.
  seedInvite(invite: StoredTransactionListInvite & { tokenHash: string }): void {
    this.invites.set(invite.id, invite);
  }
}

function toPublic(row: StoredRow): TransactionListInvite {
  return {
    id: row.id,
    listId: row.listId,
    role: row.role,
    email: row.email,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
  };
}
