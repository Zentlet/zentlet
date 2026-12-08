import { Injectable } from '@nestjs/common';
import type { TransactionListRole } from '@repo/database';

import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { ListPlacementPort } from '../domain/list-placement.port';

const CONTRIBUTOR_ROLES: readonly TransactionListRole[] = ['owner', 'editor'];
const DEFAULT_CURRENCY = 'PEN';

@Injectable()
export class PrismaListPlacementAdapter extends ListPlacementPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async acceptsBudgetIn(listId: string, userId: string): Promise<boolean> {
    const membership = await this.prisma.transactionListMember.findUnique({
      where: { listId_userId: { listId, userId } },
      select: { role: true, list: { select: { currency: true, privateOwnerId: true, archivedAt: true } } },
    });
    if (!membership || membership.list.archivedAt || !CONTRIBUTOR_ROLES.includes(membership.role)) {
      return false;
    }
    if (membership.list.privateOwnerId === userId) {
      return true;
    }
    if (membership.list.privateOwnerId) {
      return false;
    }
    return membership.list.currency === (await this.accountCurrency(userId));
  }

  private async accountCurrency(userId: string): Promise<string> {
    const preference = await this.prisma.userPreference.findUnique({ where: { userId }, select: { currency: true } });
    return preference?.currency ?? DEFAULT_CURRENCY;
  }
}
