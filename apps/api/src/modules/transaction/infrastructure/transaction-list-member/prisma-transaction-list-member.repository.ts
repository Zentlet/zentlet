import { Injectable } from '@nestjs/common';
import type { TransactionListMember as TransactionListMemberRow } from '@repo/database';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type { TransactionListRole } from '../../domain/transaction-list/transaction-list';
import type { TransactionListMember } from '../../domain/transaction-list-member/transaction-list-member';
import { TransactionListMemberRepository } from '../../domain/transaction-list-member/transaction-list-member.repository';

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

  async findAll(listId: string): Promise<TransactionListMember[]> {
    const rows = await this.prisma.transactionListMember.findMany({ where: { listId }, orderBy: { joinedAt: 'asc' } });
    return rows.map(toDomain);
  }

  async create(listId: string, userId: string, role: TransactionListRole): Promise<void> {
    await this.prisma.transactionListMember.create({ data: { listId, userId, role } });
  }

  async updateRole(listId: string, userId: string, role: TransactionListRole): Promise<void> {
    await this.prisma.transactionListMember.update({ where: { listId_userId: { listId, userId } }, data: { role } });
  }

  async remove(listId: string, userId: string): Promise<void> {
    await this.prisma.transactionListMember.deleteMany({ where: { listId, userId } });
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
