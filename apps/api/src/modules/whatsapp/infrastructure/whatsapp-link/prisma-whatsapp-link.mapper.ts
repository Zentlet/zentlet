import type { WhatsappLink as WhatsappLinkRow } from '@repo/database';
import { z } from 'zod';

import type { Conversation, WhatsappLink } from '../../domain/whatsapp-link/whatsapp-link';

const storedMovementDraftSchema = z.object({
  type: z.enum(['expense', 'income']).nullable(),
  amount: z.number().nullable(),
  categoryId: z.string().nullable(),
  description: z.string().nullable(),
  date: z.string().nullable(),
});

const storedConversationOrNullWhenUnreadableSchema = z
  .object({
    drafts: z.array(storedMovementDraftSchema),
    lastRecorded: z.array(z.string()),
    history: z.array(z.object({ from: z.enum(['user', 'bot']), text: z.string() })),
  })
  .nullable()
  .catch(null);

function activeConversation(row: WhatsappLinkRow, now: Date): Conversation | null {
  if (!row.conversationExpiresAt || row.conversationExpiresAt <= now) {
    return null;
  }
  return storedConversationOrNullWhenUnreadableSchema.parse(row.conversation);
}

export function toWhatsappLink(row: WhatsappLinkRow, now = new Date()): WhatsappLink {
  return {
    userId: row.userId,
    phone: row.phone,
    conversation: activeConversation(row, now),
    createdAt: row.createdAt,
  };
}
