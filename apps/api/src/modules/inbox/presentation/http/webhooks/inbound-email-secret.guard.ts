import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

import { hasBearerSecret } from '../../../../../shared/presentation/http/bearer-secret';
import { secretsMatch } from '../secrets-match';

const BASIC_PREFIX = 'Basic ';

function hasBasicSecret(authorizationHeader: string | undefined, secret: string | undefined): boolean {
  if (!secret || !authorizationHeader?.startsWith(BASIC_PREFIX)) {
    return false;
  }
  const credentials = Buffer.from(authorizationHeader.slice(BASIC_PREFIX.length), 'base64').toString();
  const password = credentials.slice(credentials.indexOf(':') + 1);
  return secretsMatch(secret, password);
}

@Injectable()
export class InboundEmailSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const authorizationHeader = context.switchToHttp().getRequest<Request>().headers.authorization;
    const secret = this.config.get<string>('INBOUND_EMAIL_SECRET');
    if (hasBearerSecret(authorizationHeader, secret) || hasBasicSecret(authorizationHeader, secret)) {
      return true;
    }
    throw new UnauthorizedException({ message: 'Unauthorized' });
  }
}
