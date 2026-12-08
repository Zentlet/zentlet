import { Injectable } from '@nestjs/common';
import type { InboxTransaction as InboxTransactionRow } from '@repo/database';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type {
  DateWindow,
  EmailMovement,
  InboxTransaction,
  InboxTransactionAcceptance,
  InboxTransactionStatus,
  MatchableCategory,
  NewInboxTransaction,
  TransactionType,
} from '../../domain/inbox-transaction/inbox-transaction';
import { InboxTransactionRepository } from '../../domain/inbox-transaction/inbox-transaction.repository';
import { isUniqueViolation } from '../../../../shared/infrastructure/prisma/db-errors';

const MAX_PENDING = 100;

function toDomain(row: InboxTransactionRow): InboxTransaction {
  return {
    id: row.id,
    userId: row.userId,
    status: row.status as InboxTransactionStatus,
    externalId: row.externalId,
    senderAddress: row.senderAddress,
    bank: row.bank,
    subject: row.subject,
    parser: row.parser,
    isVerified: row.isVerified,
    isNewSender: row.isNewSender,
    type: row.type as TransactionType,
    amount: row.amount ? row.amount.toNumber() : null,
    currency: row.currency,
    merchant: row.merchant,
    description: row.description,
    categoryId: row.categoryId,
    isLearned: row.isLearned,
    transactionDate: row.transactionDate,
    cardLast4: row.cardLast4,
    reference: row.reference,
    duplicateOfId: row.duplicateOfId,
    transactionId: row.transactionId,
    resolvedAt: row.resolvedAt,
    receivedAt: row.receivedAt,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class PrismaInboxTransactionRepository extends InboxTransactionRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findPending(userId: string): Promise<InboxTransaction[]> {
    const rows = await this.prisma.inboxTransaction.findMany({
      where: { userId, status: 'pending' },
      orderBy: [{ transactionDate: 'desc' }, { receivedAt: 'desc' }],
      take: MAX_PENDING,
    });
    return rows.map(toDomain);
  }

  async findPendingOwned(userId: string, id: string): Promise<InboxTransaction | null> {
    const row = await this.prisma.inboxTransaction.findFirst({ where: { id, userId, status: 'pending' } });
    return row ? toDomain(row) : null;
  }

  async hasReference(userId: string, reference: string, amount: number): Promise<boolean> {
    const existing = await this.prisma.inboxTransaction.findFirst({ where: { userId, reference, amount }, select: { id: true } });
    return existing !== null;
  }

  async insert(item: NewInboxTransaction): Promise<'created' | 'duplicate'> {
    try {
      await this.prisma.inboxTransaction.create({ data: item });
      return 'created';
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'duplicate';
      }
      throw error;
    }
  }

  async categoryBelongsTo(userId: string, categoryId: string): Promise<boolean> {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, userId }, select: { id: true } });
    return category !== null;
  }

  async findMatchableCategories(userId: string): Promise<MatchableCategory[]> {
    return this.prisma.category.findMany({ where: { userId }, select: { id: true, name: true, icon: true, color: true } });
  }

  async findSimilarTransactionId(userId: string, movement: EmailMovement, window: DateWindow): Promise<string | null> {
    const match = await this.prisma.transaction.findFirst({
      where: { userId, type: movement.type, amount: movement.amount, transactionDate: { gte: window.from, lte: window.to } },
      select: { id: true },
    });
    return match?.id ?? null;
  }

  async markDismissed(id: string): Promise<boolean> {
    const { count } = await this.prisma.inboxTransaction.updateMany({
      where: { id, status: 'pending' },
      data: { status: 'dismissed', resolvedAt: new Date() },
    });
    return count > 0;
  }

  async markAccepted(id: string, acceptance: InboxTransactionAcceptance): Promise<boolean> {
    const { count } = await this.prisma.inboxTransaction.updateMany({
      where: { id, status: 'pending' },
      data: {
        status: 'accepted',
        categoryId: acceptance.categoryId,
        transactionId: acceptance.transactionId,
        resolvedAt: new Date(),
      },
    });
    return count > 0;
  }
}
