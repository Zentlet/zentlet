import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { EnsurePrivateTransactionListUseCase } from '../../../transaction/application/use-cases/ensure-private-transaction-list/ensure-private-transaction-list.use-case';
import { PrivateListPort } from '../../domain/private-list.port';

@Injectable()
export class TransactionPrivateListAdapter extends PrivateListPort {
  constructor(
    private readonly ensurePrivateTransactionList: EnsurePrivateTransactionListUseCase,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async idFor(userId: string): Promise<string> {
    const existing = await this.findPrivateList(userId);
    if (existing) {
      return existing.id;
    }
    await this.ensurePrivateTransactionList.execute(userId);
    const created = await this.findPrivateList(userId);
    if (!created) {
      throw new Error(`Private list of user "${userId}" is missing right after ensuring it`);
    }
    return created.id;
  }

  private findPrivateList(userId: string): Promise<{ id: string } | null> {
    return this.prisma.transactionList.findUnique({ where: { privateOwnerId: userId }, select: { id: true } });
  }
}
