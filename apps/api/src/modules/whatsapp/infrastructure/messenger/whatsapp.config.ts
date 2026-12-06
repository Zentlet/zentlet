import type { ConfigService } from '@nestjs/config';

export type WhatsappMessengerConfig = {
  accessToken: string;
  phoneNumberId: string;
  graphVersion: string;
};

const DEFAULT_GRAPH_VERSION = 'v23.0';

export function readWhatsappMessengerConfig(config: ConfigService): WhatsappMessengerConfig | null {
  const accessToken = config.get<string>('WHATSAPP_ACCESS_TOKEN')?.trim();
  const phoneNumberId = config.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
  if (!accessToken || !phoneNumberId) {
    return null;
  }

  return {
    accessToken,
    phoneNumberId,
    graphVersion: config.get<string>('WHATSAPP_GRAPH_VERSION')?.trim() || DEFAULT_GRAPH_VERSION,
  };
}
