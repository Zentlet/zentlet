import { Global, Module } from '@nestjs/common';
import { ResilienceService } from '@nestjs/resilience';
import { ResendEmailSender } from './resend-email-sender';
import { EmailService } from './email.service';
import { EmailSender } from './email';

const PROVIDERS: Record<string, (resilience: ResilienceService) => EmailSender | null> = {
  resend: (resilience) =>
    process.env.RESEND_API_KEY ? new ResendEmailSender(process.env.RESEND_API_KEY, resilience) : null,
};

@Global()
@Module({
  providers: [
    {
      provide: EmailSender,
      inject: [ResilienceService],
      useFactory: (resilience: ResilienceService) => PROVIDERS[process.env.EMAIL_PROVIDER || 'resend']?.(resilience) ?? null,
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
