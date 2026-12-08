import type { ChatLanguage } from '../../domain/chat-profile';
import type { WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import { emptyMovementDraft, type MovementDraft } from '../../domain/whatsapp-link/whatsapp-link';
import { matchCategory } from '../entry-parsing/category-matching';
import { SPOKEN_LANGUAGES } from '../entry-parsing/parse-entry';
import { findSpokenAmount } from '../entry-parsing/spoken-amount';
import { normalizeText } from '../entry-parsing/text-folding';
import { validAmountOrNull, type MissingField } from './movement-draft.rules';

const MAX_ANSWER_LEFTOVER = 12;
const MAX_CATEGORY_ANSWER_WORDS = 3;

function answeredAmount(text: string, language: ChatLanguage): MovementDraft | null {
  const amount = findSpokenAmount(text, SPOKEN_LANGUAGES[language]);
  if (!amount) {
    return null;
  }
  const leftover = text.replace(amount.match, '').trim();
  return leftover.length <= MAX_ANSWER_LEFTOVER ? { ...emptyMovementDraft(), amount: validAmountOrNull(amount.value) } : null;
}

function answeredCategory(text: string, categories: WhatsappCategory[]): MovementDraft | null {
  const clean = normalizeText(text);
  const exact = categories.find((category) => normalizeText(category.name) === clean);
  if (exact) {
    return { ...emptyMovementDraft(), categoryId: exact.id };
  }
  if (clean.split(/\s+/).length > MAX_CATEGORY_ANSWER_WORDS) {
    return null;
  }
  const categoryId = matchCategory(clean, categories);
  return categoryId ? { ...emptyMovementDraft(), categoryId } : null;
}

export function quickAnswer(
  text: string,
  missing: MissingField,
  categories: WhatsappCategory[],
  language: ChatLanguage,
): MovementDraft | null {
  return missing === 'amount' ? answeredAmount(text, language) : answeredCategory(text, categories);
}
