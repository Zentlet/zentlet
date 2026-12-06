import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  CREDENTIAL_PROVIDER_ID,
  type Account,
} from '../../domain/account/account';
import { AccountRepository } from '../../domain/account/account.repository';

@Injectable()
export class PrismaAccountRepository extends AccountRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findByProvider(
    providerId: string,
    accountId: string,
  ): Promise<Account | null> {
    return this.prisma.account.findFirst({ where: { providerId, accountId } });
  }

  async findCredentialByUserId(userId: string): Promise<Account | null> {
    return this.prisma.account.findFirst({
      where: { userId, providerId: CREDENTIAL_PROVIDER_ID },
    });
  }

  async create(account: Account): Promise<Account> {
    return this.prisma.account.create({ data: account });
  }

  async upgradeCredentialHash(
    userId: string,
    currentHash: string,
    upgradedHash: string,
  ): Promise<boolean> {
    const upgraded = await this.prisma.account.updateMany({
      where: {
        userId,
        providerId: CREDENTIAL_PROVIDER_ID,
        password: currentHash,
      },
      data: { password: upgradedHash },
    });
    return upgraded.count > 0;
  }

  async setCredentialPassword(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    const credential = await this.findCredentialByUserId(userId);
    if (credential) {
      await this.prisma.account.update({
        where: { id: credential.id },
        data: { password: passwordHash },
      });
      return;
    }
    const now = new Date();
    await this.create({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: CREDENTIAL_PROVIDER_ID,
      userId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  }
}
