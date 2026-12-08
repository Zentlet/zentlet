import type { WhatsappLink as WhatsappLinkRow } from '@repo/database';
import { describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type { Conversation } from '../../domain/whatsapp-link/whatsapp-link';
import { toWhatsappLink } from './prisma-whatsapp-link.mapper';
import { PrismaWhatsappLinkRepository } from './prisma-whatsapp-link.repository';

const NOW = new Date('2026-10-15T15:00:00.000Z');

const conversationWrittenByAppsWeb = {
  drafts: [{ type: 'expense', amount: 18, categoryId: null, description: 'Taxi', date: '2026-10-14' }],
  lastRecorded: ['0b8c3c1e-1f2a-5b3c-8d4e-5f6a7b8c9d0e'],
  history: [
    { from: 'user', text: 'ayer taxi 18' },
    { from: 'bot', text: '¿En qué categoría pongo Taxi (S/ 18.00)?' },
  ],
};

function row(overrides: Partial<WhatsappLinkRow>): WhatsappLinkRow {
  return {
    id: 'link-1',
    userId: 'user-1',
    phone: '51987654321',
    conversation: null,
    conversationExpiresAt: null,
    lastMessageAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  } as WhatsappLinkRow;
}

describe('toWhatsappLink', () => {
  it('reads an active conversation row written by apps/web', () => {
    const link = toWhatsappLink(
      row({ conversation: conversationWrittenByAppsWeb, conversationExpiresAt: new Date(NOW.getTime() + 60_000) }),
      NOW,
    );

    expect(link.conversation).toEqual(conversationWrittenByAppsWeb);
  });

  it('ignores an expired conversation', () => {
    const link = toWhatsappLink(row({ conversation: conversationWrittenByAppsWeb, conversationExpiresAt: NOW }), NOW);

    expect(link.conversation).toBeNull();
  });

  it('treats a row in any other shape as no conversation instead of failing', () => {
    const legacyApiShape = { pending: null, lastRecordedId: null, history: [] };
    const link = toWhatsappLink(row({ conversation: legacyApiShape, conversationExpiresAt: new Date(NOW.getTime() + 60_000) }), NOW);

    expect(link.conversation).toBeNull();
  });
});

describe('PrismaWhatsappLinkRepository.saveConversation', () => {
  it('writes the conversation exactly in the shape apps/web reads', async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const prisma = { whatsappLink: { updateMany } } as unknown as PrismaService;
    const repository = new PrismaWhatsappLinkRepository(prisma);
    const conversation = conversationWrittenByAppsWeb as Conversation;
    const expiresAt = new Date(NOW.getTime() + 30 * 60_000);

    await repository.saveConversation('user-1', conversation, expiresAt);

    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      data: { conversation: conversationWrittenByAppsWeb, conversationExpiresAt: expiresAt, lastMessageAt: expect.any(Date) },
    });
  });
});
