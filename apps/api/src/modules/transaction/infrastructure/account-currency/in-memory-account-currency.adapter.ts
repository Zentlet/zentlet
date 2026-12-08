import { Injectable } from '@nestjs/common';

import { AccountCurrencyPort } from '../../domain/account-currency.port';
import { InMemoryTransactionStore } from '../in-memory-transaction.store';

@Injectable()
export class InMemoryAccountCurrencyAdapter extends AccountCurrencyPort {
  constructor(private readonly store = new InMemoryTransactionStore()) {
    super();
  }

  async currencyOf(userId: string): Promise<string> {
    return this.store.accountCurrencyOf(userId);
  }

  seedAccountCurrency(userId: string, currency: string): void {
    this.store.accountCurrencies.set(userId, currency);
  }
}
