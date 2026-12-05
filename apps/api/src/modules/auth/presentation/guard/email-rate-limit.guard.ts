import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';

import { MAX_EMAIL_LENGTH } from '../auth.constants';
import { BaseRateLimitGuard } from './base-rate-limit.guard';
import type { RateLimitRule } from './rate-limit.types';

const emailSchema = z.email().max(MAX_EMAIL_LENGTH);

@Injectable()
export class EmailRateLimitGuard extends BaseRateLimitGuard {
  protected keyFor(rule: RateLimitRule, request: Request): string | null {
    if (!rule.byEmail) {
      return null;
    }

    const email = (request.body as { email?: unknown } | undefined)?.email;

    if (typeof email !== 'string') {
      return null;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const parsed = emailSchema.safeParse(normalizedEmail);

    if (!parsed.success) {
      return null;
    }

    return `auth:${rule.name}:email:${parsed.data}`;
  }
}
