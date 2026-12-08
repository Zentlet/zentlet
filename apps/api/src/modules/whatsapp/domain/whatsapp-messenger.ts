import type { WhatsappReply } from './whatsapp-reply';

export type WhatsappMedia = {
  data: Uint8Array;
  mediaType: string;
};

export abstract class WhatsappMessenger {
  abstract send(phone: string, reply: WhatsappReply): Promise<void>;
  abstract markRead(messageId: string): Promise<void>;
  abstract downloadMedia(mediaId: string): Promise<WhatsappMedia | null>;
}
