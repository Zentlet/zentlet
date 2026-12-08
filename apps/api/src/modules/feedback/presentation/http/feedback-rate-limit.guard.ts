import { type CanActivate, type ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';

import { RateLimitService } from '../../../../shared/infrastructure/rate-limit/rate-limit.service';
import type { User } from '../../../user/domain/user';

const FEEDBACK_PER_HOUR = 10;
const HOUR_SECONDS = 60 * 60;

type AuthenticatedRequest = Request & { user: User };

@Injectable()
export class FeedbackRateLimitGuard implements CanActivate {
  constructor(private readonly rateLimitService: RateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const { user } = http.getRequest<AuthenticatedRequest>();

    const { allowed } = await this.rateLimitService.hit(`feedback:${user.id}`, FEEDBACK_PER_HOUR, HOUR_SECONDS * 1000);
    if (!allowed) {
      http.getResponse<Response>().setHeader('Retry-After', String(HOUR_SECONDS));
      throw new HttpException({ message: 'Too many requests' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    return true;
  }
}
