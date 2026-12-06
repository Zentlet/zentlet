import type { ResiliencePolicy, ResilienceService } from '@nestjs/resilience';

import { EmailSender, type Email } from './email';

const API_URL = 'https://api.resend.com';

export class ResendEmailSender extends EmailSender {
  readonly name = 'resend';
  private readonly resilience: ResiliencePolicy;

  constructor(
    private readonly apiKey: string,
    resilience: ResilienceService,
  ) {
    super();
    this.resilience = resilience.preset('email');
  }

  async send(email: Email, from: string): Promise<void> {
    await this.resilience.execute(
      async ({ signal }) => {
        const response = await fetch(`${API_URL}/emails`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from, to: email.to, subject: email.subject, html: email.html, text: email.text }),
          signal,
        });
        if (!response.ok) throw new Error(`Email provider responded ${response.status}`);
      },
      { source: 'ResendEmailSender.send' },
    );
  }
}
