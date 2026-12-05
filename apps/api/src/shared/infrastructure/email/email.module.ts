import { Global, Module } from '@nestjs/common';
import { ResendEmailSender } from './resend-email-sender';
import { EmailService } from './email.service';
import { EmailSender } from './email';

const PROVIDERS: Record<string, () => EmailSender | null> = {
  resend: () => (process.env.RESEND_API_KEY ? new ResendEmailSender(process.env.RESEND_API_KEY) : null),
};

@Global()
@Module({
  providers: [
    {
      provide: EmailSender,
      useFactory: () => PROVIDERS[process.env.EMAIL_PROVIDER || 'resend']?.() ?? null,
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
