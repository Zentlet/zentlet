import { Injectable } from '@nestjs/common';

import { hashLinkCode } from '../../../domain/whatsapp-link-code/whatsapp-link-code';
import { WhatsappLinkCodeRepository } from '../../../domain/whatsapp-link-code/whatsapp-link-code.repository';
import { WhatsappLinkRepository } from '../../../domain/whatsapp-link/whatsapp-link.repository';
import type { ConsumeLinkCodeInput } from './consume-link-code.input';

export type ConsumeLinkCodeOutput = { status: 'linked'; userId: string } | { status: 'invalid_or_expired' };

@Injectable()
export class ConsumeLinkCodeUseCase {
  constructor(
    private readonly linkCodes: WhatsappLinkCodeRepository,
    private readonly links: WhatsappLinkRepository,
  ) {}

  async execute({ code, phone }: ConsumeLinkCodeInput, now = new Date()): Promise<ConsumeLinkCodeOutput> {
    const userId = await this.linkCodes.deleteReturningUnexpiredOwner(hashLinkCode(code), now);
    if (!userId) {
      return { status: 'invalid_or_expired' };
    }

    await this.links.linkReplacingPrevious(userId, phone);
    return { status: 'linked', userId };
  }
}
