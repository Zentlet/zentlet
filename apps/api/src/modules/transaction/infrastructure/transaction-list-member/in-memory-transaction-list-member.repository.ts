import { Injectable } from '@nestjs/common';

import type { TransactionListRole } from '../../domain/transaction-list/transaction-list';
import type { TransactionListMember } from '../../domain/transaction-list-member/transaction-list-member';
import { TransactionListMemberRepository } from '../../domain/transaction-list-member/transaction-list-member.repository';
import { InMemoryTransactionStore } from '../in-memory-transaction.store';

@Injectable()
export class InMemoryTransactionListMemberRepository extends TransactionListMemberRepository {
  constructor(private readonly store = new InMemoryTransactionStore()) {
    super();
  }

  async find(listId: string, userId: string): Promise<TransactionListMember | null> {
    return this.store.findMember(listId, userId);
  }

  async findAll(listId: string): Promise<TransactionListMember[]> {
    return this.store.members
      .filter((member) => member.listId === listId)
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  }

  async findName(userId: string): Promise<string> {
    return this.store.profileOf(userId).name;
  }

  async create(listId: string, userId: string, role: TransactionListRole): Promise<void> {
    this.store.members.push({ listId, userId, role, joinedAt: new Date() });
  }

  async updateRole(listId: string, actingOwnerId: string, memberId: string, role: TransactionListRole): Promise<'updated' | 'not_owner'> {
    if (!this.isOwner(listId, actingOwnerId)) {
      return 'not_owner';
    }
    const member = this.store.findMember(listId, memberId);
    if (member) {
      member.role = role;
    }
    return 'updated';
  }

  async remove(listId: string, userId: string): Promise<void> {
    await this.returnTransactionsToPrivateList(listId, userId);
    this.store.removeMember(listId, userId);
  }

  async removeAsOwner(listId: string, actingOwnerId: string, memberId: string): Promise<'removed' | 'not_owner'> {
    if (!this.isOwner(listId, actingOwnerId)) {
      return 'not_owner';
    }
    await this.remove(listId, memberId);
    return 'removed';
  }

  async transferOwnership(listId: string, fromUserId: string, toUserId: string): Promise<'transferred' | 'not_current_owner'> {
    if (!this.isOwner(listId, fromUserId)) {
      return 'not_current_owner';
    }

    const newOwner = this.store.findMember(listId, toUserId);
    if (newOwner) {
      newOwner.role = 'owner';
    }
    const list = this.store.lists.get(listId);
    if (list) {
      this.store.lists.set(listId, { ...list, ownerId: toUserId });
    }
    this.store.removeMember(listId, fromUserId);
    return 'transferred';
  }

  seedMember(listId: string, userId: string, role: TransactionListRole, joinedAt = new Date()): void {
    this.store.members.push({ listId, userId, role, joinedAt });
  }

  private isOwner(listId: string, userId: string): boolean {
    return this.store.findMember(listId, userId)?.role === 'owner';
  }

  private async returnTransactionsToPrivateList(listId: string, userId: string): Promise<void> {
    const hasTransactionsInList = [...this.store.transactions.values()].some(
      (transaction) => transaction.listId === listId && transaction.userId === userId,
    );
    if (!hasTransactionsInList) {
      return;
    }
    await this.store.ensurePrivateList(userId);
    this.store.moveTransactionsToPrivateLists({ listId, userId });
  }
}
