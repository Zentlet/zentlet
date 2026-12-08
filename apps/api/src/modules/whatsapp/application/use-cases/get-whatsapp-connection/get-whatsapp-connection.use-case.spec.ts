import { describe, expect, it } from 'vitest';

import { FakeWhatsappChannel } from '../../../infrastructure/whatsapp-channel/fake-whatsapp-channel';
import { InMemoryWhatsappLinkRepository } from '../../../infrastructure/whatsapp-link/in-memory-whatsapp-link.repository';
import { GetWhatsappConnectionUseCase } from './get-whatsapp-connection.use-case';

describe('GetWhatsappConnectionUseCase', () => {
  it('describes an unlinked user while WhatsApp is available', async () => {
    const useCase = new GetWhatsappConnectionUseCase(new InMemoryWhatsappLinkRepository(), new FakeWhatsappChannel('51999888777'));

    expect(await useCase.execute({ userId: 'user-1' })).toEqual({ isAvailable: true, phone: null, linkedAt: null });
  });

  it('describes the linked phone and when it was linked', async () => {
    const links = new InMemoryWhatsappLinkRepository();
    await links.linkReplacingPrevious('user-1', '51987654321');
    const linkedAt = (await links.findByUserId('user-1'))?.createdAt;
    const useCase = new GetWhatsappConnectionUseCase(links, new FakeWhatsappChannel('51999888777'));

    expect(await useCase.execute({ userId: 'user-1' })).toEqual({ isAvailable: true, phone: '51987654321', linkedAt });
  });

  it('reports WhatsApp as unavailable without a business phone', async () => {
    const useCase = new GetWhatsappConnectionUseCase(new InMemoryWhatsappLinkRepository(), new FakeWhatsappChannel(null));

    expect(await useCase.execute({ userId: 'user-1' })).toEqual({ isAvailable: false, phone: null, linkedAt: null });
  });
});
