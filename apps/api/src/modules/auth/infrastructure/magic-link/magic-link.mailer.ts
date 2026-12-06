import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  MagicLinkHandler,
  type MagicLink,
  type MagicLinkAccount,
} from '@nestjs/authentication';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { UserRepository } from '../../../users/domain/user.repository';
import { magicLinkEmail } from '../auth-email/account-emails';

@Injectable()
export class MagicLinkMailer extends MagicLinkHandler {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly emailService: EmailService,
    private readonly logger: Logger,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('magicLink', this);
  }

  async send(link: MagicLink): Promise<void> {
    const user = await this.userRepository.findByEmail(link.email);
    if (!user?.emailVerified) {
      return;
    }
    void this.emailService
      .send(magicLinkEmail({ to: link.email, url: link.url, code: link.code }))
      .catch((error: unknown) =>
        this.logger.error({ err: error }, 'auth.magic_link_email_failed'),
      );
  }

  async resolveUser(email: string): Promise<MagicLinkAccount | null> {
    const user = await this.userRepository.findByEmail(email);
    if (!user?.emailVerified) {
      return null;
    }
    return { id: user.id, email: user.email };
  }
}
