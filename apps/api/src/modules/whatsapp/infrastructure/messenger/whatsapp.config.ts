import type { ConfigService } from '@nestjs/config';

export type WhatsappMessengerConfig = {
  accessToken: string;
  phoneNumberId: string;
  graphVersion: string;
};

export type WhatsappConfig = WhatsappMessengerConfig & {
  appSecret: string;
  verifyToken: string;
  businessPhone: string;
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

export function readWhatsappConfig(config: ConfigService): WhatsappConfig | null {
  const messengerConfig = readWhatsappMessengerConfig(config);
  const appSecret = config.get<string>('WHATSAPP_APP_SECRET')?.trim();
  const verifyToken = config.get<string>('WHATSAPP_VERIFY_TOKEN')?.trim();
  const businessPhoneDigits = config.get<string>('WHATSAPP_BUSINESS_PHONE')?.replace(/\D/g, '');
  if (!messengerConfig || !appSecret || !verifyToken || !businessPhoneDigits) {
    return null;
  }

  return { ...messengerConfig, appSecret, verifyToken, businessPhone: businessPhoneDigits };
}
