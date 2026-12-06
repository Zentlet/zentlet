import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

type SessionRow = {
  token: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
  updatedAt: Date;
};

// `@nestjs/authentication` keys a session by the SHA-256 of the cookie token, stored in the
// `token` column; `updatedAt` holds the last activity. Rows written by better-auth keep the raw
// token there, so they never match a hash and are swept once they expire.
function toRecord(row: SessionRow): SessionRecord {
  return {
    id: row.token,
    userId: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    lastActiveAt: row.updatedAt,
  };
}

@Injectable()
export class PrismaAuthSessionRepository implements SessionStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }

  async getSession(id: string): Promise<SessionRecord | undefined> {
    const row = await this.prisma.session.findUnique({ where: { token: id } });
    return row ? toRecord(row) : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.prisma.session.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    await this.prisma.session.create({
      data: {
        id: randomUUID(),
        token: record.id,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        updatedAt: record.lastActiveAt,
      },
    });
  }

  // Raw SQL: one conditional UPDATE that only moves forward, and that no client-side
  // `@updatedAt` handling can turn into a write of "now".
  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "session" SET "updatedAt" = ${lastActiveAt}
      WHERE "token" = ${id} AND "updatedAt" < ${lastActiveAt}`;
  }

  async deleteSession(id: string): Promise<boolean> {
    const { count } = await this.prisma.session.deleteMany({
      where: { token: id },
    });
    return count > 0;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.prisma.session.findMany({ where: { userId } });
    return rows.map(toRecord);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }
}
