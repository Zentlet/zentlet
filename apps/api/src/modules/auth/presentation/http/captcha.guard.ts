import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { CaptchaVerifier } from '../../domain/captcha/captcha-verifier';

export const CAPTCHA_HEADER = 'x-captcha-response';
const CAPTCHA_METADATA = 'auth:captcha';

export const RequireCaptcha = () => SetMetadata(CAPTCHA_METADATA, true);

@Injectable()
export class CaptchaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly captchaVerifier: CaptchaVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.get<boolean | undefined>(
      CAPTCHA_METADATA,
      context.getHandler(),
    );
    if (!required || !this.captchaVerifier.isEnabled) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const token = request.headers[CAPTCHA_HEADER];
    const passed = await this.captchaVerifier.verify(
      typeof token === 'string' ? token : undefined,
      request.ip,
    );
    if (!passed)
      throw new ForbiddenException({
        code: 'CAPTCHA_FAILED',
        message: 'Captcha verification failed',
      });
    return true;
  }
}
