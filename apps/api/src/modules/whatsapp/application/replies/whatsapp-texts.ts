import type { ChatLanguage } from '../../domain/chat-profile';
import { ENGLISH_TEXTS, SPANISH_TEXTS, type WhatsappTextKey } from './whatsapp-texts.catalog';

export type TextValues = Record<string, string | number>;
export type Translate = (key: WhatsappTextKey, values?: TextValues) => string;

const CATALOGS: Record<ChatLanguage, Record<WhatsappTextKey, string>> = { es: SPANISH_TEXTS, en: ENGLISH_TEXTS };

const PLURAL_ARGUMENT = /\{(\w+), plural, one \{([^}]*)\} other \{([^}]*)\}\}/g;
const SIMPLE_ARGUMENT = /\{(\w+)\}/g;
const PLURAL_COUNT_MARK = /#/g;

function interpolate(template: string, values: TextValues, language: ChatLanguage): string {
  const plurals = new Intl.PluralRules(language);
  return template
    .replace(PLURAL_ARGUMENT, (_whole, name: string, one: string, other: string) => {
      const count = Number(values[name]);
      const branch = plurals.select(count) === 'one' ? one : other;
      return branch.replace(PLURAL_COUNT_MARK, new Intl.NumberFormat(language).format(count));
    })
    .replace(SIMPLE_ARGUMENT, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

export function translatorFor(language: ChatLanguage): Translate {
  const catalog = CATALOGS[language];
  return (key, values = {}) => interpolate(catalog[key], values, language);
}
