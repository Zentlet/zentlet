import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { EmailVerificationService, Public } from '@nestjs/authentication';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { UserRepository } from '../../../users/domain/user/user.repository';
import { emailSchema, type EmailBody } from './schemas/email.schema';
import {
  verifyEmailSchema,
  type VerifyEmailBody,
} from './schemas/verify-email.schema';
import { CaptchaGuard, RequireCaptcha } from '../guard/captcha.guard';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { EmailRateLimitGuard } from '../guard/email-rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';

@UseGuards(RateLimitGuard, CaptchaGuard, EmailRateLimitGuard)
@Public()
@Controller('auth/email')
export class EmailVerificationController {
  constructor(
    private readonly emailVerificationService: EmailVerificationService,
    private readonly userRepository: UserRepository,
    private readonly logger: Logger,
  ) {}

  @RateLimit({ name: 'verify-email', limit: 10, windowSeconds: 60 })
  @Post('verify')
  @HttpCode(200)
  async verify(@Body({ schema: verifyEmailSchema }) body: VerifyEmailBody) {
    const verified = await this.emailVerificationService.verify(body.token);
    if (!verified) {
      throw new BadRequestException({
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired link',
      });
    }
    return { email: verified.email, emailVerified: true };
  }

  @RequireCaptcha()
  @RateLimit({
    name: 'resend-verification',
    limit: 3,
    windowSeconds: 600,
    byEmail: true,
  })
  @Post('verification')
  @HttpCode(202)
  resend(@Body({ schema: emailSchema }) body: EmailBody) {
    void this.sendVerificationLink(body.email);
  }

  private async sendVerificationLink(email: string): Promise<void> {
    try {
      const user = await this.userRepository.findByEmail(email);
      if (user && !user.emailVerified) {
        await this.emailVerificationService.send(user);
      }
    } catch (error) {
      this.logger.error({ err: error }, 'auth.verification_email_failed');
    }
  }
}
