import {
  Body,
  Controller,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { MagicLinkService, Public } from '@nestjs/authentication';
import { CaptchaGuard, RequireCaptcha } from '../guard/captcha.guard';
import { EmailRateLimitGuard } from '../guard/email-rate-limit.guard';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';
import {
  consumeMagicLinkSchema,
  requestMagicLinkSchema,
  signInCodeSchema,
  type ConsumeMagicLinkBody,
  type RequestMagicLinkBody,
  type SignInCodeBody,
} from './schemas/magic-link.schema';

const DEFAULT_REDIRECT = '/';
const INVALID_LINK = {
  code: 'INVALID_TOKEN',
  message: 'Invalid or expired link',
};
const INVALID_CODE = {
  code: 'INVALID_CODE',
  message: 'Invalid or expired code',
};

@UseGuards(RateLimitGuard, CaptchaGuard, EmailRateLimitGuard)
@Public()
@Controller('auth/magic-link')
export class MagicLinkController {
  constructor(private readonly magicLinkService: MagicLinkService) {}

  @RequireCaptcha()
  @RateLimit({
    name: 'magic-link-request',
    limit: 3,
    windowSeconds: 600,
    byEmail: true,
  })
  @Post()
  @HttpCode(202)
  async request(
    @Body({ schema: requestMagicLinkSchema }) body: RequestMagicLinkBody,
  ) {
    await this.magicLinkService.create(body.email, {
      redirectTo: body.redirectTo,
    });
  }

  @RateLimit({ name: 'magic-link-consume', limit: 10, windowSeconds: 60 })
  @Post('consume')
  @HttpCode(200)
  async consume(
    @Body({ schema: consumeMagicLinkSchema }) body: ConsumeMagicLinkBody,
  ) {
    const result = await this.magicLinkService.consume(body.token);
    if (!result) {
      throw new UnauthorizedException(INVALID_LINK);
    }
    return {
      redirectTo: result.redirectTo ?? DEFAULT_REDIRECT,
      mfaRequired: result.session.mfa === 'pending',
    };
  }

  @RateLimit({
    name: 'magic-link-code',
    limit: 10,
    windowSeconds: 60,
    byEmail: true,
  })
  @Post('code')
  @HttpCode(200)
  async code(@Body({ schema: signInCodeSchema }) body: SignInCodeBody) {
    const result = await this.magicLinkService.consumeCode(
      body.email,
      body.code,
    );
    if (!result) {
      throw new UnauthorizedException(INVALID_CODE);
    }
    return {
      redirectTo: result.redirectTo ?? DEFAULT_REDIRECT,
      mfaRequired: result.session.mfa === 'pending',
    };
  }
}
