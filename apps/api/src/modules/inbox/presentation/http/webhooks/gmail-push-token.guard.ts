import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

import { firstQueryValue } from '../first-query-value';
import { secretsMatch } from '../secrets-match';

@Injectable()
export class GmailPushTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const expectedToken = this.config.get<string>('GMAIL_PUSH_SECRET')?.trim();
    if (secretsMatch(expectedToken, firstQueryValue(request.query.token))) {
      return true;
    }
    throw new UnauthorizedException({ message: 'Unauthorized' });
  }
}
