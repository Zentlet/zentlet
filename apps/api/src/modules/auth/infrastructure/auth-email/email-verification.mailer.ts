import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  EmailVerificationHandler,
  type EmailVerificationLink,
} from '@nestjs/authentication';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { UserRepository } from '../../../users/domain/user/user.repository';
import { verificationEmail } from './account-emails';

@Injectable()
export class EmailVerificationMailer extends EmailVerificationHandler {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly emailService: EmailService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  async send(link: EmailVerificationLink): Promise<void> {
    const user = await this.userRepository.findById(link.userId);
    await this.emailService.send(
      verificationEmail({
        to: link.email,
        name: user?.name ?? '',
        url: link.url,
      }),
    );
  }

  markVerified(userId: string, email: string): Promise<boolean> {
    return this.userRepository.markEmailVerified(userId, email);
  }
}
