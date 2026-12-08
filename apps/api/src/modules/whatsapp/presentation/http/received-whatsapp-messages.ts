import { whatsappMessageSchema, whatsappWebhookSchema, type WhatsappMessagePayload } from './schemas/whatsapp-webhook.schema';

const WHATSAPP_BUSINESS_ACCOUNT_OBJECT = 'whatsapp_business_account';
const MESSAGES_FIELD = 'messages';
const TEXT_MESSAGE_TYPE = 'text';

export type ReceivedWhatsappMessage = {
  id: string;
  phone: string;
  text: string | null;
};

export function parseReceivedWhatsappMessages(rawBody: Buffer, phoneNumberId: string): ReceivedWhatsappMessage[] {
  const payload = whatsappWebhookSchema.safeParse(parseJsonOrNull(rawBody));
  if (!payload.success || payload.data.object !== WHATSAPP_BUSINESS_ACCOUNT_OBJECT) {
    return [];
  }

  return payload.data.entry
    .flatMap((entry) => entry.changes)
    .filter((change) => change.field === MESSAGES_FIELD && change.value.metadata?.phone_number_id === phoneNumberId)
    .flatMap((change) => change.value.messages ?? [])
    .flatMap((rawMessage) => {
      const message = whatsappMessageSchema.safeParse(rawMessage);
      return message.success ? [toReceivedMessage(message.data)] : [];
    });
}

function toReceivedMessage(message: WhatsappMessagePayload): ReceivedWhatsappMessage {
  const text = message.type === TEXT_MESSAGE_TYPE && message.text ? message.text.body : null;
  return { id: message.id, phone: message.from, text };
}

function parseJsonOrNull(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString('utf8'));
  } catch {
    return null;
  }
}
