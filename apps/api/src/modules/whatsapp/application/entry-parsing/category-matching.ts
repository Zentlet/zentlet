import type { WhatsappCategory } from '../../domain/whatsapp-ledger/whatsapp-ledger';
import type { MovementType } from '../../domain/whatsapp-link/whatsapp-link';
import type { SpokenLanguage } from './spoken-language';
import { normalizeText } from './text-folding';

const INCOME_WORDS = [
  'salario', 'sueldo', 'nomina', 'quincena', 'ingreso', 'cobro', 'cobre', 'venta', 'vendi', 'reembolso',
  'devolucion', 'me pagaron', 'me depositaron', 'bono', 'aguinaldo', 'gratificacion', 'freelance', 'salary',
  'paycheck', 'payroll', 'income', 'refund', 'reimbursement', 'bonus', 'got paid',
];

const WORD_SEPARATOR = /[^a-z0-9ñ]+/;
const MIN_WORD_LENGTH = 3;
const STEM_LENGTH = 4;
const EXACT_MATCH_SCORE = 3;
const PARTIAL_MATCH_SCORE = 2;

export function inferIncomeFromWords(text: string): MovementType | null {
  const clean = normalizeText(text);
  return INCOME_WORDS.some((word) => clean.includes(word)) ? 'income' : null;
}

function significantWords(normalized: string): string[] {
  return normalized.split(WORD_SEPARATOR).filter((word) => word.length >= MIN_WORD_LENGTH);
}

function wordScore(word: string, name: string, nameWords: string[]): number {
  if (name === word) {
    return EXACT_MATCH_SCORE;
  }
  const isPartial = nameWords.some((nameWord) => nameWord.startsWith(word) || word.startsWith(nameWord.slice(0, STEM_LENGTH)));
  return isPartial ? PARTIAL_MATCH_SCORE : 0;
}

function categoryScore(words: string[], category: WhatsappCategory): number {
  const name = normalizeText(category.name);
  const nameWords = significantWords(name);
  return words.reduce((best, word) => Math.max(best, wordScore(word, name, nameWords)), 0);
}

export function matchCategory(text: string, categories: WhatsappCategory[]): string | null {
  const words = significantWords(normalizeText(text));
  if (!words.length) {
    return null;
  }

  let best: { id: string; score: number } | null = null;
  for (const category of categories) {
    const score = categoryScore(words, category);
    if (score > (best?.score ?? 0)) {
      best = { id: category.id, score };
    }
  }
  return best?.id ?? null;
}

export function matchCategoryBySynonym(text: string, categories: WhatsappCategory[], language: SpokenLanguage): string | null {
  const clean = ` ${normalizeText(text)} `;
  const names = categories.map((category) => ({ id: category.id, name: normalizeText(category.name) }));
  for (const { words, categoryStems } of language.synonyms) {
    if (!words.some((word) => clean.includes(` ${word} `))) {
      continue;
    }
    const category = names.find(({ name }) => categoryStems.some((stem) => name.includes(stem)));
    if (category) {
      return category.id;
    }
  }
  return null;
}
