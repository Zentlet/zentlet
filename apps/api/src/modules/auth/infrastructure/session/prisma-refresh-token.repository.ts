import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { Prisma } from '@repo/database';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

const LONGEST_FAMILY_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000;

@Injectable()
export class PrismaRefreshTokenRepository implements RefreshTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!row) {
      return undefined;
    }
    return {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
      ...(row.usedAt ? { usedAt: row.usedAt } : {}),
      ...(row.claims !== null
        ? { claims: row.claims as Record<string, unknown> }
        : {}),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({
        where: { familyExpiresAt: { lt: record.createdAt } },
      }),
      this.prisma.refreshTokenRevocation.deleteMany({
        where: { expiresAt: { lt: record.createdAt } },
      }),
      this.prisma.refreshToken.create({
        data: {
          id: record.id,
          familyId: record.familyId,
          userId: record.userId,
          createdAt: record.createdAt,
          expiresAt: record.expiresAt,
          familyExpiresAt: record.familyExpiresAt,
          usedAt: record.usedAt ?? null,
          claims: (record.claims as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
        },
      }),
    ]);
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const marked = await this.prisma.refreshToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: at },
    });
    return marked.count > 0;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const fallbackExpiry = new Date(Date.now() + LONGEST_FAMILY_LIFETIME_MS);
    await this.prisma.$executeRaw`
      INSERT INTO "refresh_token_revocation" ("familyId", "expiresAt")
      SELECT ${familyId}, COALESCE(MAX("familyExpiresAt"), ${fallbackExpiry})
      FROM "refresh_token"
      WHERE "familyId" = ${familyId}
      ON CONFLICT ("familyId") DO NOTHING
    `;
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const revocation = await this.prisma.refreshTokenRevocation.findUnique({
      where: { familyId },
    });
    return revocation !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.prisma.$executeRaw`
      INSERT INTO "refresh_token_revocation" ("familyId", "expiresAt")
      SELECT "familyId", MAX("familyExpiresAt")
      FROM "refresh_token"
      WHERE "userId" = ${userId}
      GROUP BY "familyId"
      ON CONFLICT ("familyId") DO NOTHING
    `;
  }
}
