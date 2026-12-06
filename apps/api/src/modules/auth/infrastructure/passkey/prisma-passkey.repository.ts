import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type PasskeyAlgorithm,
  type PasskeyChallengeRecord,
  type PasskeyRecord,
  type PasskeyStore,
} from '@nestjs/authentication';
import type { Passkey } from '@repo/database';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

const RECORD_NOT_FOUND = 'P2025';

function toPasskeyRecord(row: Passkey): PasskeyRecord {
  return {
    id: row.id,
    userId: row.userId,
    userHandle: row.userHandle,
    publicKey: row.publicKey,
    algorithm: row.algorithm as PasskeyAlgorithm,
    counter: Number(row.counter),
    ...(row.transports.length > 0 ? { transports: row.transports } : {}),
    createdAt: row.createdAt,
    ...(row.lastUsedAt ? { lastUsedAt: row.lastUsedAt } : {}),
  };
}

@Injectable()
export class PrismaPasskeyRepository implements PasskeyStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ passkeys: this });
  }

  async savePasskeyChallenge(record: PasskeyChallengeRecord): Promise<void> {
    await this.prisma.passkeyChallenge.create({
      data: {
        id: record.id,
        type: record.type,
        userId: record.userId ?? null,
        userHandle: record.userHandle ?? null,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
      },
    });
    await this.prisma.passkeyChallenge.deleteMany({
      where: { expiresAt: { lte: record.createdAt } },
    });
  }

  async consumePasskeyChallenge(
    id: string,
  ): Promise<PasskeyChallengeRecord | undefined> {
    try {
      const row = await this.prisma.passkeyChallenge.delete({ where: { id } });
      return {
        id: row.id,
        type: row.type as PasskeyChallengeRecord['type'],
        ...(row.userId ? { userId: row.userId } : {}),
        ...(row.userHandle ? { userHandle: row.userHandle } : {}),
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
      };
    } catch (error) {
      if ((error as { code?: string }).code === RECORD_NOT_FOUND) {
        return undefined;
      }
      throw error;
    }
  }

  async savePasskey(record: PasskeyRecord): Promise<void> {
    await this.prisma.passkey.create({
      data: {
        id: record.id,
        userId: record.userId,
        userHandle: record.userHandle,
        publicKey: record.publicKey,
        algorithm: record.algorithm,
        counter: BigInt(record.counter),
        transports: record.transports ?? [],
        createdAt: record.createdAt,
        lastUsedAt: record.lastUsedAt ?? null,
      },
    });
  }

  async getPasskey(id: string): Promise<PasskeyRecord | undefined> {
    const row = await this.prisma.passkey.findUnique({ where: { id } });
    return row ? toPasskeyRecord(row) : undefined;
  }

  async listUserPasskeys(userId: string): Promise<PasskeyRecord[]> {
    const rows = await this.prisma.passkey.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toPasskeyRecord);
  }

  async touchPasskey(
    id: string,
    counter: number,
    usedAt: Date,
  ): Promise<boolean> {
    const counterMustAdvance =
      counter === 0
        ? { counter: BigInt(0) }
        : { counter: { lt: BigInt(counter) } };
    const written = await this.prisma.passkey.updateMany({
      where: { id, ...counterMustAdvance },
      data: { counter: BigInt(counter), lastUsedAt: usedAt },
    });
    return written.count > 0;
  }

  async deletePasskey(id: string, userId: string): Promise<boolean> {
    const deleted = await this.prisma.passkey.deleteMany({
      where: { id, userId },
    });
    return deleted.count > 0;
  }
}
