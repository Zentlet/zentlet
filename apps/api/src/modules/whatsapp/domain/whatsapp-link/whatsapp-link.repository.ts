import type { Conversation, WhatsappLink } from './whatsapp-link';

export abstract class WhatsappLinkRepository {
  abstract findByUserId(userId: string): Promise<WhatsappLink | null>;
  abstract findByPhone(phone: string): Promise<WhatsappLink | null>;
  abstract linkReplacingPrevious(userId: string, phone: string): Promise<void>;
  abstract unlink(userId: string): Promise<boolean>;
  abstract saveConversation(userId: string, conversation: Conversation, expiresAt: Date): Promise<void>;
}
