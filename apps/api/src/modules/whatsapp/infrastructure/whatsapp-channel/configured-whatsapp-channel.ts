import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { WhatsappChannel } from '../../domain/whatsapp-channel';
import { readWhatsappConfig, type WhatsappConfig } from '../messenger/whatsapp.config';

export type WhatsappWebhookCredentials = {
  appSecret: string;
  verifyToken: string;
  phoneNumberId: string;
};

@Injectable()
export class ConfiguredWhatsappChannel extends WhatsappChannel {
  private readonly config: WhatsappConfig | null;

  constructor(configService: ConfigService) {
    super();
    this.config = readWhatsappConfig(configService);
  }

  businessPhone(): string | null {
    return this.config?.businessPhone ?? null;
  }

  webhookCredentials(): WhatsappWebhookCredentials | null {
    if (!this.config) {
      return null;
    }

    const { appSecret, verifyToken, phoneNumberId } = this.config;
    return { appSecret, verifyToken, phoneNumberId };
  }
}
