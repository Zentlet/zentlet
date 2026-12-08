import { describe, expect, it } from 'vitest';

import { hashLinkCode, LINK_CODE_TTL_MS, normalizeLinkCode } from '../../../domain/whatsapp-link-code/whatsapp-link-code';
import { FakeWhatsappChannel } from '../../../infrastructure/whatsapp-channel/fake-whatsapp-channel';
import { InMemoryWhatsappLinkCodeRepository } from '../../../infrastructure/whatsapp-link-code/in-memory-whatsapp-link-code.repository';
import { GenerateLinkCodeUseCase, type GeneratedLinkCode, type GenerateLinkCodeOutput } from './generate-link-code.use-case';

const BUSINESS_PHONE = '51999888777';

function createdLinkCode(output: GenerateLinkCodeOutput): GeneratedLinkCode {
  if (output.status !== 'created') {
    throw new Error(`expected a created link code, got ${output.status}`);
  }
  return output.linkCode;
}

describe('GenerateLinkCodeUseCase', () => {
  it('saves only the hash of a freshly generated code, valid for 10 minutes', async () => {
    const linkCodes = new InMemoryWhatsappLinkCodeRepository();
    const useCase = new GenerateLinkCodeUseCase(linkCodes, new FakeWhatsappChannel(BUSINESS_PHONE));
    const now = new Date('2026-10-15T12:00:00.000Z');

    const linkCode = createdLinkCode(await useCase.execute({ userId: 'user-1' }, now));

    expect(linkCode.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(linkCode.expiresAt).toEqual(new Date(now.getTime() + LINK_CODE_TTL_MS));

    const rawCode = normalizeLinkCode(linkCode.code);
    const userId = await linkCodes.deleteReturningUnexpiredOwner(hashLinkCode(rawCode), now);
    expect(userId).toBe('user-1');
  });

  it('links to a WhatsApp chat with the business phone prefilled with the link command', async () => {
    const useCase = new GenerateLinkCodeUseCase(new InMemoryWhatsappLinkCodeRepository(), new FakeWhatsappChannel(BUSINESS_PHONE));

    const linkCode = createdLinkCode(await useCase.execute({ userId: 'user-1' }));

    expect(linkCode.url).toBe(`https://wa.me/${BUSINESS_PHONE}?text=vincular%20${linkCode.code}`);
  });

  it('replaces any code the same user had already requested', async () => {
    const linkCodes = new InMemoryWhatsappLinkCodeRepository();
    const useCase = new GenerateLinkCodeUseCase(linkCodes, new FakeWhatsappChannel(BUSINESS_PHONE));
    const now = new Date('2026-10-15T12:00:00.000Z');

    const first = createdLinkCode(await useCase.execute({ userId: 'user-1' }, now));
    await useCase.execute({ userId: 'user-1' }, now);

    const firstHash = hashLinkCode(normalizeLinkCode(first.code));
    expect(await linkCodes.deleteReturningUnexpiredOwner(firstHash, now)).toBeNull();
  });

  it('reports WhatsApp as not available without a business phone', async () => {
    const useCase = new GenerateLinkCodeUseCase(new InMemoryWhatsappLinkCodeRepository(), new FakeWhatsappChannel(null));

    expect(await useCase.execute({ userId: 'user-1' })).toEqual({ status: 'not_available' });
  });
});
