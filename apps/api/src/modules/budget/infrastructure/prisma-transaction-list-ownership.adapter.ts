import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { TransactionListOwnershipPort } from '../domain/transaction-list-ownership.port';

@Injectable()
export class PrismaTransactionListOwnershipAdapter extends TransactionListOwnershipPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async belongsToUser(listId: string, userId: string): Promise<boolean> {
    const list = await this.prisma.transactionList.findFirst({ where: { id: listId, ownerId: userId }, select: { id: true } });
    return list !== null;
  }
}
