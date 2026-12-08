import { Injectable } from '@nestjs/common';

import { Logger } from '../logger/logger';
import { RateLimitService } from '../rate-limit/rate-limit.service';

const AI_CALLS_PER_MINUTE = 30;
const WINDOW_MS = 60_000;

@Injectable()
export class AiQuota {
  constructor(
    private readonly rateLimit: RateLimitService,
    private readonly logger: Logger,
  ) {}

  async allowCall(userId: string, operation: string): Promise<boolean> {
    const { allowed, count } = await this.rateLimit.hit(`ai:${userId}`, AI_CALLS_PER_MINUTE, WINDOW_MS);
    const isFirstRefusalInWindow = count === AI_CALLS_PER_MINUTE + 1;
    if (isFirstRefusalInWindow) {
      this.logger.warn({ userId, operation }, 'ai.rate_limited');
    }
    return allowed;
  }
}
