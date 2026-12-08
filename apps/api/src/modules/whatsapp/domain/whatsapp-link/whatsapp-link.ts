export type MovementType = 'expense' | 'income';

export type MovementDraft = {
  type: MovementType | null;
  amount: number | null;
  categoryId: string | null;
  description: string | null;
  date: string | null;
};

export type ConversationTurn = {
  from: 'user' | 'bot';
  text: string;
};

export type Conversation = {
  drafts: MovementDraft[];
  lastRecorded: string[];
  history: ConversationTurn[];
};

export type WhatsappLink = {
  userId: string;
  phone: string;
  conversation: Conversation | null;
  createdAt: Date;
};

export const CONVERSATION_TTL_MS = 30 * 60_000;

export const emptyConversation = (): Conversation => ({ drafts: [], lastRecorded: [], history: [] });

export const emptyMovementDraft = (): MovementDraft => ({
  type: null,
  amount: null,
  categoryId: null,
  description: null,
  date: null,
});
