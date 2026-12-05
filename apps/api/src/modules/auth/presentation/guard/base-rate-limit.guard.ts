import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';

import { RateLimitService } from '../../../../shared/infrastructure/rate-limit/rate-limit.service';
import { RATE_LIMIT_METADATA } from '../auth.constants';
import type { RateLimitRule } from './rate-limit.types';

@Injectable()
export abstract class BaseRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimitService: RateLimitService,
  ) {}

  protected abstract keyFor(
    rule: RateLimitRule,
    request: Request,
  ): string | null;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<RateLimitRule | undefined>(
      RATE_LIMIT_METADATA,
      [context.getHandler(), context.getClass()],
    );

    if (!rule) {
      return true;
    }

    const http = context.switchToHttp();
    const key = this.keyFor(rule, http.getRequest<Request>());

    if (!key) {
      return true;
    }

    const { allowed } = await this.rateLimitService.hit(
      key,
      rule.limit,
      rule.windowSeconds * 1000,
    );

    if (!allowed) {
      http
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

    return true;
  }
}
