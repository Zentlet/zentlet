import { SetMetadata } from '@nestjs/common';

import { RATE_LIMIT_METADATA } from '../auth.constants';

export type RateLimitRule = {
  name: string;
  limit: number;
  windowSeconds: number;
  byEmail?: boolean;
};

export const RateLimit = (rule: RateLimitRule) =>
  SetMetadata(RATE_LIMIT_METADATA, rule);
