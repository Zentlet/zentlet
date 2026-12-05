import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { EmailVerificationService, Public } from '@nestjs/authentication';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { UserRepository } from '../../domain/user/user.repository';
import {
  emailSchema,
  verifyEmailSchema,
  type EmailBody,
  type VerifyEmailBody,
} from './auth.schemas';

@Public()
@Controller('auth/email')
export class EmailVerificationController {
  constructor(
    private readonly emailVerificationService: EmailVerificationService,
    private readonly userRepository: UserRepository,
    private readonly logger: Logger,
  ) {}

  @Post('verify')
  @HttpCode(200)
  async verify(@Body({ schema: verifyEmailSchema }) body: VerifyEmailBody) {
    const verified = await this.emailVerificationService.verify(body.token);
    if (!verified)
      throw new BadRequestException({
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired link',
      });
    return { email: verified.email, emailVerified: true };
  }

  @Post('verification')
  @HttpCode(202)
  resend(@Body({ schema: emailSchema }) body: EmailBody) {
    void this.sendVerificationLink(body.email);
  }

  private async sendVerificationLink(email: string): Promise<void> {
    try {
      const user = await this.userRepository.findByEmail(email);
      if (user && !user.emailVerified)
        await this.emailVerificationService.send(user);
    } catch (error) {
      this.logger.error({ err: error }, 'auth.verification_email_failed');
    }
  }
}
