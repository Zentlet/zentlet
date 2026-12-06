import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ResilienceService, type ResiliencePolicy } from '@nestjs/resilience';

import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { WhatsappMessenger } from '../../domain/whatsapp-messenger';
import { readWhatsappMessengerConfig, type WhatsappMessengerConfig } from './whatsapp.config';

const GRAPH_URL = 'https://graph.facebook.com';
const MAX_TEXT_LENGTH = 4096;

@Injectable()
export class WhatsappCloudMessenger extends WhatsappMessenger {
  private readonly config: WhatsappMessengerConfig | null;
  private readonly resilience: ResiliencePolicy;

  constructor(
    private readonly logger: Logger,
    resilience: ResilienceService,
    configService: ConfigService,
  ) {
    super();
    this.config = readWhatsappMessengerConfig(configService);
    this.resilience = resilience.preset('whatsapp');
  }

  async send(phone: string, text: string): Promise<void> {
    const config = this.config;
    if (!config) {
      this.logger.warn({ phone }, 'whatsapp.messenger_not_configured');
      return;
    }

    await this.resilience.execute(
      async ({ signal }) => {
        const response = await fetch(`${GRAPH_URL}/${config.graphVersion}/${config.phoneNumberId}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: phone,
            type: 'text',
            text: { body: text.slice(0, MAX_TEXT_LENGTH), preview_url: false },
          }),
          signal,
        });

        if (!response.ok) {
          throw new Error(`WhatsApp send failed with ${response.status}: ${await response.text()}`);
        }
      },
      { source: 'WhatsappCloudMessenger.send' },
    );
  }
}
