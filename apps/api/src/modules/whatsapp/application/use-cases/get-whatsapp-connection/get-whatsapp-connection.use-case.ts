import { Injectable } from '@nestjs/common';

import { WhatsappChannel } from '../../../domain/whatsapp-channel';
import { WhatsappLinkRepository } from '../../../domain/whatsapp-link/whatsapp-link.repository';
import type { GetWhatsappConnectionInput } from './get-whatsapp-connection.input';

export type WhatsappConnection = {
  isAvailable: boolean;
  phone: string | null;
  linkedAt: Date | null;
};

@Injectable()
export class GetWhatsappConnectionUseCase {
  constructor(
    private readonly links: WhatsappLinkRepository,
    private readonly channel: WhatsappChannel,
  ) {}

  async execute({ userId }: GetWhatsappConnectionInput): Promise<WhatsappConnection> {
    const link = await this.links.findByUserId(userId);
    return {
      isAvailable: this.channel.businessPhone() !== null,
      phone: link?.phone ?? null,
      linkedAt: link?.createdAt ?? null,
    };
  }
}
