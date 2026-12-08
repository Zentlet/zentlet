import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { AccountCurrencyPort } from '../../domain/account-currency.port';
import { findAccountCurrency } from '../transaction-list/prisma-private-list';

@Injectable()
export class PrismaAccountCurrencyAdapter extends AccountCurrencyPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  currencyOf(userId: string): Promise<string> {
    return findAccountCurrency(this.prisma, userId);
  }
}
