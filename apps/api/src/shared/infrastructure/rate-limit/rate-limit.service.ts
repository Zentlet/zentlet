import { Injectable } from '@nestjs/common';
import { KvService } from '../kv/kv.service';
import { Logger } from '../logger/logger';
import { PrismaService } from '../prisma/prisma.service';

export interface RateLimitResult {
  allowed: boolean;
  count: number;
}

// Every distinct key is a row when the key-value store is down; windows are minutes, so a day-old row is dead.
const STALE_ROW_SECONDS = 24 * 60 * 60;
const CLEANUP_PROBABILITY = 0.01;

@Injectable()
export class RateLimitService {
  constructor(
    private readonly kv: KvService,
    private readonly prisma: PrismaService,
    private readonly logger: Logger,
  ) {}

  /** Counts one use of `key` in a fixed window. Lets the request through if no backend answers. */
  async hit(
    key: string,
    limit: number,
    windowMs: number,
  ): Promise<RateLimitResult> {
    const count = await this.kv.withStore((store) =>
      store.increment(`rate:${key}`, windowMs),
    );
    if (count !== null) return { allowed: count <= limit, count };
    return this.hitDatabase(key, limit, windowMs);
  }

  private async hitDatabase(
    key: string,
    limit: number,
    windowMs: number,
  ): Promise<RateLimitResult> {
    try {
      const [row] = await this.prisma.$queryRaw<{ count: number }[]>`
        INSERT INTO "usage_limit" ("key", "count", "windowStart")
        VALUES (${key}, 1, now())
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE
            WHEN "usage_limit"."windowStart" <= now() - make_interval(secs => ${windowMs / 1000}) THEN 1
            ELSE "usage_limit"."count" + 1
          END,
          "windowStart" = CASE
            WHEN "usage_limit"."windowStart" <= now() - make_interval(secs => ${windowMs / 1000}) THEN now()
            ELSE "usage_limit"."windowStart"
          END
        RETURNING "count"`;
      await this.sweepStaleRows();
      const count = Number(row.count);
      return { allowed: count <= limit, count };
    } catch (error) {
      this.logger.error(
        { err: error, key: key.split(':')[0] },
        'rate_limit.unavailable',
      );
      return { allowed: true, count: 0 };
    }
  }

  private async sweepStaleRows(): Promise<void> {
    if (Math.random() >= CLEANUP_PROBABILITY) return;
    try {
      await this.prisma.$executeRaw`
        DELETE FROM "usage_limit" WHERE "windowStart" < now() - make_interval(secs => ${STALE_ROW_SECONDS})`;
    } catch (error) {
      this.logger.error({ err: error }, 'rate_limit.sweep_failed');
    }
  }
}
