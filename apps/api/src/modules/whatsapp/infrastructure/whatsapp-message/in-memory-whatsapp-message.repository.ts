import { Injectable } from '@nestjs/common';

import { WhatsappMessageRepository } from '../../domain/whatsapp-message/whatsapp-message.repository';

@Injectable()
export class InMemoryWhatsappMessageRepository extends WhatsappMessageRepository {
  private readonly seen = new Set<string>();

  async markSeenIfFirstDelivery(id: string): Promise<boolean> {
    if (this.seen.has(id)) {
      return false;
    }
    this.seen.add(id);
    return true;
  }
}
