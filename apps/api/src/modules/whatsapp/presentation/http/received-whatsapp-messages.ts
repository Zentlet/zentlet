import type { HandleIncomingMessageInput } from '../../application/use-cases/handle-incoming-message/handle-incoming-message.input';
import { whatsappMessageSchema, whatsappWebhookSchema, type WhatsappMessagePayload } from './schemas/whatsapp-webhook.schema';

const WHATSAPP_BUSINESS_ACCOUNT_OBJECT = 'whatsapp_business_account';
const MESSAGES_FIELD = 'messages';

export function parseReceivedWhatsappMessages(rawBody: Buffer, phoneNumberId: string): HandleIncomingMessageInput[] {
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

function toReceivedMessage(message: WhatsappMessagePayload): HandleIncomingMessageInput {
  const envelope = { id: message.id, phone: message.from };
  const interactiveChoice = message.interactive?.button_reply ?? message.interactive?.list_reply;

  if (message.type === 'text' && message.text) {
    return { ...envelope, kind: 'text', text: message.text.body };
  }
  if (message.type === 'interactive' && interactiveChoice) {
    return { ...envelope, kind: 'choice', choiceId: interactiveChoice.id };
  }
  if (message.type === 'button' && message.button?.payload) {
    return { ...envelope, kind: 'choice', choiceId: message.button.payload };
  }
  if (message.type === 'audio' && message.audio) {
    return { ...envelope, kind: 'audio', mediaId: message.audio.id };
  }
  if (message.type === 'image' && message.image) {
    return { ...envelope, kind: 'image', mediaId: message.image.id, caption: message.image.caption ?? null };
  }
  return { ...envelope, kind: 'unsupported' };
}

function parseJsonOrNull(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString('utf8'));
  } catch {
    return null;
  }
}
