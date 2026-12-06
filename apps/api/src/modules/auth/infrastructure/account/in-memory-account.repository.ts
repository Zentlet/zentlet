import { Injectable } from '@nestjs/common';
import {
  CREDENTIAL_PROVIDER_ID,
  type Account,
} from '../../domain/account/account';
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
          account.userId === userId &&
          account.providerId === CREDENTIAL_PROVIDER_ID,
      ) ?? null
    );
  }

  async create(account: Account): Promise<Account> {
    this.accounts.push(account);
    return account;
  }

  async upgradeCredentialHash(
    userId: string,
    currentHash: string,
    upgradedHash: string,
  ): Promise<boolean> {
    const index = this.accounts.findIndex(
      (account) =>
        account.userId === userId &&
        account.providerId === CREDENTIAL_PROVIDER_ID &&
        account.password === currentHash,
    );
    if (index === -1) {
      return false;
    }
    this.accounts[index] = {
      ...this.accounts[index],
      password: upgradedHash,
      updatedAt: new Date(),
    };
    return true;
  }

  async setCredentialPassword(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    const index = this.accounts.findIndex(
      (account) =>
        account.userId === userId &&
        account.providerId === CREDENTIAL_PROVIDER_ID,
    );
    const now = new Date();
    if (index === -1) {
      this.accounts.push({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: CREDENTIAL_PROVIDER_ID,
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
