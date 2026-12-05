import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { z } from 'zod';
import type { Request, Response } from 'express';
import { RateLimitService } from '../../../../shared/infrastructure/rate-limit/rate-limit.service';

const RATE_LIMIT_METADATA = 'auth:rate-limit';

export type RateLimitRule = {
  name: string;
  limit: number;
  windowSeconds: number;
  /** Also counts per address in the body, so one mailbox cannot be flooded from many IPs. */
  byEmail?: boolean;
};

export const RateLimit = (rule: RateLimitRule) =>
  SetMetadata(RATE_LIMIT_METADATA, rule);

const MAX_EMAIL_LENGTH = 254;
const emailShape = z.email().max(MAX_EMAIL_LENGTH);

@Injectable()
abstract class BaseRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimitService: RateLimitService,
  ) {}

  protected abstract keysFor(rule: RateLimitRule, request: Request): string[];

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.get<RateLimitRule | undefined>(
      RATE_LIMIT_METADATA,
      context.getHandler(),
    );
    if (!rule) return true;

    const request = context.switchToHttp().getRequest<Request>();
    for (const key of this.keysFor(rule, request)) {
      const { allowed } = await this.rateLimitService.hit(
        key,
        rule.limit,
        rule.windowSeconds * 1000,
      );
      if (!allowed) {
        context
          .switchToHttp()
          .getResponse<Response>()
          .setHeader('Retry-After', String(rule.windowSeconds));
        throw new HttpException(
          {
            code: 'RATE_LIMITED',
            message: 'Too many attempts, try again later',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    return true;
  }
}

/** Counts per client address. Runs before the captcha, so a flood costs nothing downstream. */
@Injectable()
export class RateLimitGuard extends BaseRateLimitGuard {
  protected keysFor(rule: RateLimitRule, request: Request): string[] {
    return [`auth:${rule.name}:ip:${request.ip ?? 'unknown'}`];
  }
}

/**
 * Counts per mailbox. Runs after the captcha: anyone can type a victim's address, so only
 * requests that proved they are not a script may spend that address's attempts.
 */
@Injectable()
export class EmailRateLimitGuard extends BaseRateLimitGuard {
  protected keysFor(rule: RateLimitRule, request: Request): string[] {
    if (!rule.byEmail) return [];
    const email = (request.body as { email?: unknown } | undefined)?.email;
    const parsed = emailShape.safeParse(
      typeof email === 'string' ? email.trim() : undefined,
    );
    if (!parsed.success) return [];
    return [`auth:${rule.name}:email:${parsed.data.toLowerCase()}`];
  }
}
