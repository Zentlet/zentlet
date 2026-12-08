import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

import { hasBearerSecret } from '../../../../shared/presentation/http/bearer-secret';

@Injectable()
export class BillingAdminSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (hasBearerSecret(request.headers.authorization, this.config.get<string>('BILLING_ADMIN_SECRET'))) {
      return true;
    }
    throw new UnauthorizedException({ message: 'Unauthorized' });
  }
}
