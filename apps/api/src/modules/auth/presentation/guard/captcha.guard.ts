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
import { CAPTCHA_HEADER, CAPTCHA_METADATA } from '../auth.constants';

export const RequireCaptcha = () => SetMetadata(CAPTCHA_METADATA, true);

@Injectable()
export class CaptchaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly captchaVerifier: CaptchaVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<boolean>(
      CAPTCHA_METADATA,
      [context.getHandler(), context.getClass()],
    );

    if (!required || !this.captchaVerifier.isEnabled) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const token = request.headers[CAPTCHA_HEADER];
    const captchaToken = typeof token === 'string' ? token : undefined;

    const passed = await this.captchaVerifier.verify(captchaToken, request.ip);

    if (!passed) {
      throw new ForbiddenException({
        code: 'CAPTCHA_FAILED',
        message: 'Captcha verification failed',
      });
    }

    return true;
  }
}
