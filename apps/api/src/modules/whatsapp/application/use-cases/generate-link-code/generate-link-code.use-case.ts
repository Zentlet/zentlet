import { Injectable } from '@nestjs/common';

import { WhatsappChannel } from '../../../domain/whatsapp-channel';
import {
  chatUrl,
  formatLinkCode,
  generateLinkCode,
  hashLinkCode,
  LINK_CODE_TTL_MS,
  linkCommandText,
} from '../../../domain/whatsapp-link-code/whatsapp-link-code';
import { WhatsappLinkCodeRepository } from '../../../domain/whatsapp-link-code/whatsapp-link-code.repository';
import type { GenerateLinkCodeInput } from './generate-link-code.input';

export type GeneratedLinkCode = {
  code: string;
  url: string;
  expiresAt: Date;
};

export type GenerateLinkCodeOutput = { status: 'created'; linkCode: GeneratedLinkCode } | { status: 'not_available' };

@Injectable()
export class GenerateLinkCodeUseCase {
  constructor(
    private readonly linkCodes: WhatsappLinkCodeRepository,
    private readonly channel: WhatsappChannel,
  ) {}

  async execute({ userId }: GenerateLinkCodeInput, now = new Date()): Promise<GenerateLinkCodeOutput> {
    const businessPhone = this.channel.businessPhone();
    if (!businessPhone) {
      return { status: 'not_available' };
    }

    const code = generateLinkCode();
    const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS);

    await this.linkCodes.saveReplacingUserCode(userId, hashLinkCode(code), expiresAt);

    return {
      status: 'created',
      linkCode: { code: formatLinkCode(code), url: chatUrl(businessPhone, linkCommandText(code)), expiresAt },
    };
  }
}
