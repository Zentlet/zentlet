import type { ThrottlerStorage } from '@nestjs/throttler';

import { KvService } from '../kv/kv.service';

/** Backs the global throttler with the shared KV store; lets requests through when it is down. */
export class KvThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly kv: KvService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    _blockDuration: number,
    throttlerName: string,
  ) {
    const storeKey = `throttle:${throttlerName}:${key}`;
    const totalHits = await this.kv.withStore((store) => store.increment(storeKey, ttl));

    if (totalHits === null) {
      return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 };
    }

    const isBlocked = totalHits > limit;
    const timeToExpire = Math.ceil(ttl / 1000);

    return {
      totalHits,
      timeToExpire,
      isBlocked,
      timeToBlockExpire: isBlocked ? timeToExpire : 0,
    };
  }
}
