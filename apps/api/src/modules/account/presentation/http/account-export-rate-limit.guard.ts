import { type CanActivate, type ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';

import { RateLimitService } from '../../../../shared/infrastructure/rate-limit/rate-limit.service';
import type { User } from '../../../user/domain/user';

const EXPORTS_PER_MINUTE = 5;
const RATE_WINDOW_SECONDS = 60;

type AuthenticatedRequest = Request & { user: User };

@Injectable()
export class AccountExportRateLimitGuard implements CanActivate {
  constructor(private readonly rateLimitService: RateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const { user } = http.getRequest<AuthenticatedRequest>();

    const { allowed } = await this.rateLimitService.hit(`export:${user.id}`, EXPORTS_PER_MINUTE, RATE_WINDOW_SECONDS * 1000);
    if (!allowed) {
      http.getResponse<Response>().setHeader('Retry-After', String(RATE_WINDOW_SECONDS));
      throw new HttpException({ message: 'Too many exports, try again in a minute' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    return true;
  }
}
