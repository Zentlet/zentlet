import { Injectable } from '@nestjs/common';
import type { TransactionListMember as TransactionListMemberRow } from '@repo/database';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type { TransactionListRole } from '../../domain/transaction-list/transaction-list';
import type { TransactionListMember } from '../../domain/transaction-list-member/transaction-list-member';
import { TransactionListMemberRepository } from '../../domain/transaction-list-member/transaction-list-member.repository';
import { ensureAuthorsHavePrivateLists, moveTransactionsToPrivateLists } from '../transaction-list/prisma-private-list';

function toDomain(row: TransactionListMemberRow): TransactionListMember {
  return {
    listId: row.listId,
    userId: row.userId,
    role: row.role,
    joinedAt: row.joinedAt,
  };
}

@Injectable()
export class PrismaTransactionListMemberRepository extends TransactionListMemberRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async find(listId: string, userId: string): Promise<TransactionListMember | null> {
    const row = await this.prisma.transactionListMember.findUnique({ where: { listId_userId: { listId, userId } } });
    if (!row) {
      return null;
    }
    return toDomain(row);
  }

  async findName(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
    return user?.name ?? '';
  }

  async findAll(listId: string): Promise<TransactionListMember[]> {
    const rows = await this.prisma.transactionListMember.findMany({ where: { listId }, orderBy: { joinedAt: 'asc' } });
    return rows.map(toDomain);
  }

  async create(listId: string, userId: string, role: TransactionListRole): Promise<void> {
    await this.prisma.transactionListMember.create({ data: { listId, userId, role } });
  }

  async updateRole(listId: string, actingOwnerId: string, memberId: string, role: TransactionListRole): Promise<'updated' | 'not_owner'> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.transactionList.updateMany({
        where: { id: listId, ownerId: actingOwnerId },
        data: { ownerId: actingOwnerId },
      });
      if (count === 0) {
        return 'not_owner';
      }
      await tx.transactionListMember.update({ where: { listId_userId: { listId, userId: memberId } }, data: { role } });
      return 'updated';
    });
  }

  async remove(listId: string, userId: string): Promise<void> {
    await ensureAuthorsHavePrivateLists(this.prisma, { listId, userId });
    await this.prisma.$transaction(async (tx) => {
      await moveTransactionsToPrivateLists(tx, { listId, userId });
      await tx.transactionListMember.deleteMany({ where: { listId, userId } });
    });
  }

  async removeAsOwner(listId: string, actingOwnerId: string, memberId: string): Promise<'removed' | 'not_owner'> {
    await ensureAuthorsHavePrivateLists(this.prisma, { listId, userId: memberId });
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.transactionList.updateMany({
        where: { id: listId, ownerId: actingOwnerId },
        data: { ownerId: actingOwnerId },
      });
      if (count === 0) {
        return 'not_owner';
      }
      await moveTransactionsToPrivateLists(tx, { listId, userId: memberId });
      await tx.transactionListMember.deleteMany({ where: { listId, userId: memberId } });
      return 'removed';
    });
  }

  async transferOwnership(listId: string, fromUserId: string, toUserId: string): Promise<'transferred' | 'not_current_owner'> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.transactionList.updateMany({
        where: { id: listId, ownerId: fromUserId },
        data: { ownerId: toUserId },
      });
      if (count === 0) {
        return 'not_current_owner';
      }

      await tx.transactionListMember.update({
        where: { listId_userId: { listId, userId: toUserId } },
        data: { role: 'owner' },
      });
      await tx.transactionListMember.deleteMany({ where: { listId, userId: fromUserId } });
      return 'transferred';
    });
  }
}
