import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type MfaStore,
  type TotpRecord,
} from '@nestjs/authentication';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

@Injectable()
export class PrismaMfaRepository implements MfaStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ mfa: this });
  }

  async getTotp(userId: string): Promise<TotpRecord | undefined> {
    const row = await this.prisma.userTotp.findUnique({ where: { userId } });
    if (!row) {
      return undefined;
    }
    return {
      secret: row.secret,
      confirmed: row.confirmed,
      ...(row.pendingSecret ? { pendingSecret: row.pendingSecret } : {}),
      ...(row.lastUsedStep !== null ? { lastUsedStep: row.lastUsedStep } : {}),
    };
  }

  async saveTotp(userId: string, record: TotpRecord | null): Promise<void> {
    if (!record) {
      await this.prisma.userTotp.deleteMany({ where: { userId } });
      return;
    }
    await this.prisma.$executeRaw`
      INSERT INTO "user_totp"
        ("userId", "secret", "confirmed", "pendingSecret", "lastUsedStep", "createdAt", "updatedAt")
      VALUES
        (${userId}, ${record.secret}, ${record.confirmed}, ${record.pendingSecret ?? null},
         ${record.lastUsedStep ?? null}, NOW(), NOW())
      ON CONFLICT ("userId") DO UPDATE SET
        "secret" = EXCLUDED."secret",
        "confirmed" = EXCLUDED."confirmed",
        "pendingSecret" = EXCLUDED."pendingSecret",
        "lastUsedStep" = GREATEST("user_totp"."lastUsedStep", EXCLUDED."lastUsedStep"),
        "updatedAt" = NOW()
    `;
  }

  async claimTotpStep(userId: string, step: number): Promise<boolean> {
    const claimed = await this.prisma.userTotp.updateMany({
      where: {
        userId,
        OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }],
      },
      data: { lastUsedStep: step },
    });
    return claimed.count > 0;
  }

  async saveRecoveryCodes(userId: string, hashes: string[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.mfaRecoveryCode.deleteMany({ where: { userId } }),
      this.prisma.mfaRecoveryCode.createMany({
        data: hashes.map((hash) => ({ userId, hash })),
        skipDuplicates: true,
      }),
    ]);
  }

  async consumeRecoveryCode(userId: string, hash: string): Promise<boolean> {
    const consumed = await this.prisma.mfaRecoveryCode.deleteMany({
      where: { userId, hash },
    });
    return consumed.count > 0;
  }

  countRecoveryCodes(userId: string): Promise<number> {
    return this.prisma.mfaRecoveryCode.count({ where: { userId } });
  }

  async recordMfaFailure(
    userId: string,
    windowMs: number,
    now: number,
  ): Promise<number> {
    const windowStart = new Date(now - windowMs);
    await this.prisma.mfaFailure.deleteMany({
      where: { userId, attemptedAt: { lte: windowStart } },
    });
    await this.prisma.mfaFailure.create({
      data: { userId, attemptedAt: new Date(now) },
    });
    return this.countMfaFailures(userId, windowMs, now);
  }

  countMfaFailures(
    userId: string,
    windowMs: number,
    now: number,
  ): Promise<number> {
    return this.prisma.mfaFailure.count({
      where: { userId, attemptedAt: { gt: new Date(now - windowMs) } },
    });
  }

  async clearMfaFailures(userId: string): Promise<void> {
    await this.prisma.mfaFailure.deleteMany({ where: { userId } });
  }
}
