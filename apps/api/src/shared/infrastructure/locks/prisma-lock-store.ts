import { Injectable } from '@nestjs/common';
import { LocksStorage, type LockAcquireResult, type LockStore } from '@nestjs/locks';

import { PrismaService } from '../prisma/prisma.service';

const FENCING_TOKEN_SEQUENCE = `pg_get_serial_sequence('distributed_lock', 'fencingToken')`;

@Injectable()
export class PrismaLockStore implements LockStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: LocksStorage,
  ) {
    storage.registerSource(this);
  }

  async acquire(key: string, owner: string, ttl: number): Promise<LockAcquireResult> {
    const rows = await this.prisma.$queryRawUnsafe<{ fencingToken: bigint }[]>(
      `INSERT INTO "distributed_lock" ("key", "owner", "fencingToken", "expiresAt")
       VALUES ($1, $2, nextval(${FENCING_TOKEN_SEQUENCE}), clock_timestamp() + ($3 * interval '1 millisecond'))
       ON CONFLICT ("key") DO UPDATE SET
         "owner" = EXCLUDED."owner",
         "fencingToken" = nextval(${FENCING_TOKEN_SEQUENCE}),
         "expiresAt" = EXCLUDED."expiresAt"
       WHERE "distributed_lock"."expiresAt" <= clock_timestamp()
       RETURNING "fencingToken"`,
      key,
      owner,
      ttl,
    );
    const row = rows[0];
    return row ? { acquired: true, fencingToken: Number(row.fencingToken) } : { acquired: false };
  }

  async renew(key: string, owner: string, ttl: number): Promise<boolean> {
    const updated = await this.prisma.$executeRawUnsafe(
      `UPDATE "distributed_lock"
       SET "expiresAt" = clock_timestamp() + ($3 * interval '1 millisecond')
       WHERE "key" = $1 AND "owner" = $2 AND "expiresAt" > clock_timestamp()`,
      key,
      owner,
      ttl,
    );
    return updated > 0;
  }

  async release(key: string, owner: string): Promise<boolean> {
    const deleted = await this.prisma.$executeRawUnsafe(
      `DELETE FROM "distributed_lock" WHERE "key" = $1 AND "owner" = $2 AND "expiresAt" > clock_timestamp()`,
      key,
      owner,
    );
    return deleted > 0;
  }
}
