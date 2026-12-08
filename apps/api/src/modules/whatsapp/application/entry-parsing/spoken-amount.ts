import { roundToCents } from '../rules/money.rules';
import type { SpokenLanguage } from './spoken-language';
import { normalizeText } from './text-folding';

export type SpokenAmount = {
  value: number;
  match: string;
};

type AmountCandidate = SpokenAmount & {
  hasCurrency: boolean;
};

const THOUSANDS_GROUPED = /^\d{1,3}(?:[ .,]\d{3})+$/;
const THOUSANDS_SEPARATORS = /[ .,]/g;
const CENTS_DIGITS = 2;
const CENTS_PER_UNIT = 100;

function parseNumberToken(token: string): number {
  if (THOUSANDS_GROUPED.test(token)) {
    return Number(token.replace(THOUSANDS_SEPARATORS, ''));
  }
  return Number(token.replace(',', '.'));
}

function toCandidate(found: RegExpMatchArray, language: SpokenLanguage): AmountCandidate | null {
  const [match, raw, cents, multiplier, currency] = found;
  let value = parseNumberToken(raw);
  if (cents) {
    value += Number(cents.padEnd(CENTS_DIGITS, '0')) / CENTS_PER_UNIT;
  }
  if (multiplier) {
    value *= language.multipliers[normalizeText(multiplier)] ?? 1;
  }
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return { value, match: match.trim(), hasCurrency: Boolean(currency || multiplier || match.startsWith('$')) };
}

function findNumberWordAmount(text: string, language: SpokenLanguage): SpokenAmount | null {
  const word = language.numberWordAmount.exec(text);
  if (!word) {
    return null;
  }
  return { value: language.numberWords[normalizeText(word[1])], match: word[0] };
}

export function findSpokenAmount(text: string, language: SpokenLanguage): SpokenAmount | null {
  const matches = Array.from(text.matchAll(language.amount), (found) => toCandidate(found, language));
  const candidates = matches.filter((candidate) => candidate !== null);
  if (!candidates.length) {
    return findNumberWordAmount(text, language);
  }
  const best = candidates.find((candidate) => candidate.hasCurrency) ?? candidates[candidates.length - 1];
  return { value: roundToCents(best.value), match: best.match };
}
