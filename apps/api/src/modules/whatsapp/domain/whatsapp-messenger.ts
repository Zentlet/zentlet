export type WhatsappMedia = {
  data: Uint8Array;
  mediaType: string;
};

export abstract class WhatsappMessenger {
  abstract send(phone: string, text: string): Promise<void>;
  abstract downloadMedia(mediaId: string): Promise<WhatsappMedia | null>;
}
