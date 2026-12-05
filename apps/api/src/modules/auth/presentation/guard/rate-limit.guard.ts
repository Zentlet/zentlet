import { Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { BaseRateLimitGuard } from './base-rate-limit.guard';
import type { RateLimitRule } from './rate-limit.types';

@Injectable()
export class RateLimitGuard extends BaseRateLimitGuard {
  protected keyFor(rule: RateLimitRule, request: Request): string {
    return `auth:${rule.name}:ip:${request.ip ?? 'unknown'}`;
  }
}
