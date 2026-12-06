import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { InboundMailbox } from '../../domain/inbound-mailbox';

@Injectable()
export class EnvInboundMailbox extends InboundMailbox {
  constructor(private readonly config: ConfigService) {
    super();
  }

  domain(): string | null {
    return this.config.get<string>('INBOUND_EMAIL_DOMAIN')?.trim().toLowerCase() || null;
  }
}
