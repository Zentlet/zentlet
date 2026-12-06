import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ResilienceService } from '@nestjs/resilience';
import { ResendEmailSender } from './resend-email-sender';
import { EmailService } from './email.service';
import { EmailSender } from './email';

const PROVIDERS: Record<string, (resilience: ResilienceService, config: ConfigService) => EmailSender | null> = {
  resend: (resilience, config) => {
    const apiKey = config.get<string>('RESEND_API_KEY');
    return apiKey ? new ResendEmailSender(apiKey, resilience) : null;
  },
};

@Global()
@Module({
  providers: [
    {
      provide: EmailSender,
      inject: [ResilienceService, ConfigService],
      useFactory: (resilience: ResilienceService, config: ConfigService) =>
        PROVIDERS[config.get('EMAIL_PROVIDER', 'resend')]?.(resilience, config) ?? null,
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
