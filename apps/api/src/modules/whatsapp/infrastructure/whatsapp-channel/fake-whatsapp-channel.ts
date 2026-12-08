import { WhatsappChannel } from '../../domain/whatsapp-channel';

export class FakeWhatsappChannel extends WhatsappChannel {
  constructor(private readonly configuredBusinessPhone: string | null) {
    super();
  }

  businessPhone(): string | null {
    return this.configuredBusinessPhone;
  }
}
