import type { ChatLanguage } from '../../domain/chat-profile';
import type { WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import type { MovementType } from '../../domain/whatsapp-link/whatsapp-link';
import { inferIncomeFromWords, matchCategory, matchCategoryBySynonym } from './category-matching';
import { buildEntryDescription, removeSpan } from './entry-description';
import { ENGLISH } from './english-language';
import { serverTodayIsoDate } from './server-calendar';
import { SPANISH } from './spanish-language';
import { findSpokenAmount } from './spoken-amount';
import { findSpokenDate } from './spoken-date';
import type { SpokenLanguage } from './spoken-language';
import { normalizeText } from './text-folding';

export type ParsedEntry = {
  type: MovementType;
  amount: number | null;
  description: string;
  categoryId: string | null;
  transactionDate: string;
};

export const SPOKEN_LANGUAGES: Record<ChatLanguage, SpokenLanguage> = { es: SPANISH, en: ENGLISH };

function inferEntryType(text: string, language: SpokenLanguage): MovementType {
  const clean = normalizeText(text);
  const isIncome = inferIncomeFromWords(clean) === 'income' || language.incomeVerbs.some((verb) => clean.includes(verb));
  return isIncome ? 'income' : 'expense';
}

export function parseEntry(entryText: string, categories: WhatsappCategory[], chatLanguage: ChatLanguage = 'es'): ParsedEntry {
  const language = SPOKEN_LANGUAGES[chatLanguage];
  const text = entryText.trim();
  const date = findSpokenDate(text, language);
  const amount = findSpokenAmount(date ? removeSpan(text, date.match) : text, language);
  const description = buildEntryDescription(text, language, amount?.match, date?.match);

  return {
    type: inferEntryType(text, language),
    amount: amount?.value ?? null,
    description,
    categoryId: matchCategory(description, categories) ?? matchCategoryBySynonym(text, categories, language),
    transactionDate: date?.isoDate ?? serverTodayIsoDate(),
  };
}
