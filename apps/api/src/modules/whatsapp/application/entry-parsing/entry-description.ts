import type { SpokenLanguage } from './spoken-language';
import { foldAccentsAndCase } from './text-folding';

const DESCRIPTION_MAX_LENGTH = 42;
const PUNCTUATION = /[.,;:!?¿¡$]/g;
const WHITESPACE = /\s+/g;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function removeSpan(text: string, span: string): string {
  if (!span) {
    return text;
  }
  const index = foldAccentsAndCase(text).indexOf(foldAccentsAndCase(span));
  return index < 0 ? text : text.slice(0, index) + ' ' + text.slice(index + span.length);
}

function removeRepeatedly(text: string, pattern: RegExp): string {
  let rest = text;
  while (pattern.test(rest)) {
    rest = rest.replace(pattern, '');
  }
  return rest;
}

export function buildEntryDescription(text: string, language: SpokenLanguage, amountMatch = '', dateMatch = ''): string {
  const rest = removeSpan(removeSpan(text, amountMatch), dateMatch)
    .replace(language.leadingVerbs, ' ')
    .replace(language.currencyWord, ' ')
    .replace(PUNCTUATION, ' ')
    .replace(WHITESPACE, ' ')
    .trim();

  const withoutConnectors = removeRepeatedly(removeRepeatedly(rest, language.connectors), language.trailingConnectors);
  return capitalize(withoutConnectors.slice(0, DESCRIPTION_MAX_LENGTH).trim());
}
