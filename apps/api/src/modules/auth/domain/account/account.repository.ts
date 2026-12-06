import type { Account } from './account';

export abstract class AccountRepository {
  abstract findByProvider(
    providerId: string,
    accountId: string,
  ): Promise<Account | null>;
  abstract findCredentialByUserId(userId: string): Promise<Account | null>;
  abstract create(account: Account): Promise<Account>;
  abstract upgradeCredentialHash(
    userId: string,
    currentHash: string,
    upgradedHash: string,
  ): Promise<boolean>;
  abstract setCredentialPassword(
    userId: string,
    passwordHash: string,
  ): Promise<void>;
}
