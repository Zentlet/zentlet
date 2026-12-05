import { Injectable } from '@nestjs/common';
import type { Account } from '../../domain/account/account';
import { AccountRepository } from '../../domain/account/account.repository';

@Injectable()
export class InMemoryAccountRepository extends AccountRepository {
  private readonly accounts: Account[] = [];

  async findByProvider(
    providerId: string,
    accountId: string,
  ): Promise<Account | null> {
    return (
      this.accounts.find(
        (account) =>
          account.providerId === providerId && account.accountId === accountId,
      ) ?? null
    );
  }

  async findCredentialByUserId(userId: string): Promise<Account | null> {
    return (
      this.accounts.find(
        (account) =>
          account.userId === userId && account.providerId === 'credential',
      ) ?? null
    );
  }

  async create(account: Account): Promise<Account> {
    this.accounts.push(account);
    return account;
  }

  async setCredentialPassword(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    const index = this.accounts.findIndex(
      (account) =>
        account.userId === userId && account.providerId === 'credential',
    );
    const now = new Date();
    if (index === -1) {
      this.accounts.push({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
      return;
    }
    this.accounts[index] = {
      ...this.accounts[index],
      password: passwordHash,
      updatedAt: now,
    };
  }
}
