import { Inject, Injectable } from '@nestjs/common';
import { ConfigService, type ConfigType } from '@nestjs/config';
import appConfig from '../../../config/app/app.config';
import { Logger } from '../logger/logger';
import { EmailSender, type Email } from './email';

@Injectable()
export class EmailService {
  constructor(
    @Inject(EmailSender) private readonly sender: EmailSender | null,
    @Inject(appConfig.KEY) private readonly config: ConfigType<typeof appConfig>,
    private readonly configService: ConfigService,
    private readonly logger: Logger,
  ) {}

  isConfigured(): boolean {
    return this.sender !== null && Boolean(this.configService.get<string>('EMAIL_FROM'));
  }

  /** Never throws: a failed send must not break sign-up or sign-in. */
  async send(email: Email): Promise<boolean> {
    const from = this.configService.get<string>('EMAIL_FROM');

    if (!this.sender || !from) {
      if (this.config.nodeEnv !== 'production') {
        this.logger.info({ to: '[dev]', subject: email.subject, text: email.text }, 'email.dev_outbox');
        return true;
      }
      this.logger.error({ subject: email.subject }, 'email.not_configured');
      return false;
    }

    try {
      await this.sender.send(email, from);
      return true;
    } catch (error) {
      this.logger.error({ err: error, provider: this.sender.name, subject: email.subject }, 'email.send_failed');
      return false;
    }
  }
}
