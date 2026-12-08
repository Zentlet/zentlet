import type { Conversation, ConversationTurn } from '../../domain/whatsapp-link/whatsapp-link';

const MAX_HISTORY_TURNS = 6;
const MAX_TURN_LENGTH = 300;

export function withTurn(conversation: Conversation, from: ConversationTurn['from'], text: string): Conversation {
  const turn = { from, text: text.trim().slice(0, MAX_TURN_LENGTH) };
  return { ...conversation, history: [...conversation.history, turn].slice(-MAX_HISTORY_TURNS) };
}
