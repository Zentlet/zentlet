import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PasswordResetService, Public } from '@nestjs/authentication';
import { emailSchema, type EmailBody } from './schemas/email.schema';
import {
  resetPasswordSchema,
  type ResetPasswordBody,
} from './schemas/reset-password.schema';
import { CaptchaGuard, RequireCaptcha } from '../guard/captcha.guard';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { EmailRateLimitGuard } from '../guard/email-rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';

@UseGuards(RateLimitGuard, CaptchaGuard, EmailRateLimitGuard)
@Public()
@Controller('auth/password')
export class PasswordResetController {
  constructor(private readonly passwordResetService: PasswordResetService) {}

  @RequireCaptcha()
  @RateLimit({
    name: 'forgot-password',
    limit: 3,
    windowSeconds: 600,
    byEmail: true,
  })
  @Post('forgot')
  @HttpCode(202)
  forgot(@Body({ schema: emailSchema }) body: EmailBody) {
    this.passwordResetService.request(body.email);
  }

  @RateLimit({ name: 'reset-password', limit: 10, windowSeconds: 60 })
  @Post('reset')
  @HttpCode(200)
  async reset(@Body({ schema: resetPasswordSchema }) body: ResetPasswordBody) {
    const result = await this.passwordResetService.reset(
      body.token,
      body.password,
    );
    if (!result) {
      throw new BadRequestException({
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired link',
      });
    }
    return { status: true };
  }
}
