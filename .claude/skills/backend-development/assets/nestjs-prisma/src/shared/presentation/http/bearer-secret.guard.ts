import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';

export function hasBearerSecret(authorizationHeader: string | undefined, secret: string | undefined): boolean {
  if (!secret || !authorizationHeader) {
    return false;
  }
  const given = Buffer.from(authorizationHeader);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

@Injectable()
export class CronSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (hasBearerSecret(request.headers.authorization, this.config.get<string>('CRON_SECRET'))) {
      return true;
    }
    throw new UnauthorizedException({ message: 'Unauthorized' });
  }
}
