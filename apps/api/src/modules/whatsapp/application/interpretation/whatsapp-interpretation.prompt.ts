import type { WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import type { PendingMovement } from '../../domain/whatsapp-link/whatsapp-link';

export type InterpretationPromptInput = {
  text: string | null;
  pending: PendingMovement;
  categories: WhatsappCategory[];
};

function describeMessage(text: string | null): string {
  if (text === null) {
    return "The message is the attached voice note: listen to it and use it as the user's text.";
  }
  return `Message: "${text}"`;
}

export function buildInterpretationPrompt({ text, pending, categories }: InterpretationPromptInput): string {
  const categoryList = categories.map((category) => `${category.id}: ${category.name}`).join('\n') || 'none';
  const pendingSummary = [
    `type=${pending.type ?? 'unknown'}`,
    `amount=${pending.amount ?? 'unknown'}`,
    `categoryId=${pending.categoryId ?? 'unknown'}`,
    `description=${pending.description ?? 'unknown'}`,
  ].join(', ');

  return [
    'You read a WhatsApp message from a user tracking personal expenses and incomes.',
    'Decide whether the message records a transaction ("record") or is small talk or a question ("chat").',
    `The user already has a pending, partially filled transaction: ${pendingSummary}.`,
    'Only choose categoryId from this exact list, or null if none fits. Never invent a category id that is not listed:',
    categoryList,
    describeMessage(text),
  ].join('\n');
}
